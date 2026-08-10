using System.Collections.Concurrent;
using MapApi.Data;
using MapApi.Hubs;
using MapApi.Models;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
using NetTopologySuite.Geometries;
using NetTopologySuite.IO;

namespace MapApi.Services;

public class VehicleSimulationService
    : IVehicleSimulationService
{
    /*
     * Her güzergah için çalışan simülasyonun
     * iptal anahtarını tutar.
     *
     * Böylece aynı güzergah için aynı anda
     * iki simülasyon başlatılması engellenir.
     */
    private readonly ConcurrentDictionary<
        int,
        CancellationTokenSource
    > _runningSimulations = new();

    private readonly IServiceScopeFactory _scopeFactory;

    private readonly IHubContext<
        VehicleSimulationHub
    > _hubContext;

    private readonly ILogger<
        VehicleSimulationService
    > _logger;

    /*
     * Dinamik simülasyon ayarları.
     */
    private const int SimulationDelayMilliseconds = 250;
    private const double MaximumSpeedKmh = 100.0;
    private const double SimulationTimeScale = 15.0;
    private const double AccelerationMetersPerSecondSquared = 1.0;
    private const double BrakingMetersPerSecondSquared = 1.5;
    private const double StopApproachDistanceMeters = 1500.0;
    private const double StopArrivalToleranceMeters = 3.0;
    private const int StopWaitingSeconds = 12;

    private sealed record SimulationStop(
        int Id,
        string Name,
        double RouteDistanceMeters
    );

    public VehicleSimulationService(
        IServiceScopeFactory scopeFactory,
        IHubContext<VehicleSimulationHub> hubContext,
        ILogger<VehicleSimulationService> logger
    )
    {
        _scopeFactory = scopeFactory;
        _hubContext = hubContext;
        _logger = logger;
    }

    public async Task<object> StartAsync(
        int routeId,
        int userId
    )
    {
        if (routeId <= 0)
        {
            throw new Exception(
                "Geçerli bir güzergah seçilmelidir."
            );
        }

        if (userId <= 0)
        {
            throw new Exception(
                "Simülasyonu başlatan kullanıcı bulunamadı."
            );
        }

        /*
         * Öncelikle güzergahı ve RouteWkt bilgisini
         * kısa ömürlü bir DbContext üzerinden okuyoruz.
         */
        await using var scope =
            _scopeFactory.CreateAsyncScope();

        var context =
            scope.ServiceProvider
                .GetRequiredService<AppDbContext>();

        var route = await context.Routes
            .AsNoTracking()
            .FirstOrDefaultAsync(currentRoute =>
                currentRoute.Id == routeId &&
                currentRoute.IsActive &&
                !currentRoute.IsDeleted
            );

        if (route == null)
        {
            throw new Exception(
                "Güzergah bulunamadı."
            );
        }

        if (string.IsNullOrWhiteSpace(route.RouteWkt))
        {
            throw new Exception(
                "Bu güzergahın rota geometrisi oluşturulmamış. Önce güzergah rotasını oluşturmalısınız."
            );
        }

        var routeLine = ReadRouteLineString(
            route.RouteWkt
        );

        if (routeLine.NumPoints < 2)
        {
            throw new Exception(
                "Simülasyon için güzergah üzerinde yeterli koordinat bulunmuyor."
            );
        }

        var routeStops = await context.Stops
            .AsNoTracking()
            .Where(stop =>
                stop.RouteId == routeId &&
                stop.IsActive &&
                !stop.IsDeleted
            )
            .OrderBy(stop => stop.OrderNumber)
            .ToListAsync();

        var simulationStops = BuildSimulationStops(
            routeLine,
            routeStops
        );

        /*
         * Uygulama belleğinde çalışan bir simülasyon
         * varsa ikinci kez başlatmayı engeller.
         */
        var cancellationTokenSource =
            new CancellationTokenSource();

        var added = _runningSimulations.TryAdd(
            routeId,
            cancellationTokenSource
        );

        if (!added)
        {
            cancellationTokenSource.Dispose();

            throw new Exception(
                "Bu güzergah için araç simülasyonu zaten çalışıyor."
            );
        }

        try
        {
            /*
             * Veritabanında yarım kalmış veya eski bir
             * aktif kayıt varsa kapatılır.
             */
            var previousSimulations =
                await context.VehicleSimulations
                    .Where(simulation =>
                        simulation.RouteId == routeId &&
                        simulation.IsRunning &&
                        !simulation.IsDeleted
                    )
                    .ToListAsync();

            foreach (var previousSimulation
                     in previousSimulations)
            {
                previousSimulation.IsRunning = false;
                previousSimulation.FinishedDate =
                    DateTime.UtcNow;

                previousSimulation.LastUpdatedDate =
                    DateTime.UtcNow;
            }

            var firstCoordinate =
                routeLine.GetCoordinateN(0);

            var simulation =
                new VehicleSimulation
                {
                    RouteId = routeId,
                    StartedByUserId = userId,

                    IsRunning = true,

                    ProgressPercent = 0,

                    CurrentLongitude =
                        firstCoordinate.X,

                    CurrentLatitude =
                        firstCoordinate.Y,

                    CurrentCoordinateIndex = 0,

                    TotalCoordinateCount =
                        routeLine.NumPoints,

                    StartedDate = DateTime.UtcNow,

                    LastUpdatedDate = DateTime.UtcNow,

                    IsActive = true,
                    IsDeleted = false
                };

            context.VehicleSimulations.Add(
                simulation
            );

            await context.SaveChangesAsync();

            /*
             * İlk konum SignalR üzerinden yayınlanır.
             */
            await SendVehiclePositionAsync(
                simulationId: simulation.Id,
                routeId: route.Id,
                routeName: route.Name,
                longitude: firstCoordinate.X,
                latitude: firstCoordinate.Y,
                progressPercent: 0,
                isRunning: true,
                currentSpeedKmh: 0,
                maximumSpeedKmh: MaximumSpeedKmh,
                nextStopName: simulationStops.FirstOrDefault()?.Name,
                distanceToNextStopMeters:
                    simulationStops.FirstOrDefault()?.RouteDistanceMeters,
                isWaitingAtStop: false,
                vehicleStatus: "Kalkışa hazırlanıyor"
            );

            /*
             * HTTP isteğini bekletmemek için simülasyon
             * arka planda başlatılır.
             *
             * Arka plan işlemi kendi DbContext scope'unu
             * oluşturacağı için mevcut request context'i
             * kullanılmaz.
             */
            _ = Task.Run(
                () => RunSimulationAsync(
                    simulation.Id,
                    route.Id,
                    route.Name,
                    routeLine,
                    simulationStops,
                    cancellationTokenSource.Token
                ),
                CancellationToken.None
            );

            return new
            {
                message =
                    "Araç simülasyonu başarıyla başlatıldı.",

                simulationId = simulation.Id,

                routeId = route.Id,

                routeName = route.Name,

                isRunning = true,

                progressPercent = 0,

                longitude = firstCoordinate.X,

                latitude = firstCoordinate.Y
            };
        }
        catch
        {
            _runningSimulations.TryRemove(
                routeId,
                out _
            );

            cancellationTokenSource.Dispose();

            throw;
        }
    }

    public async Task<object> StopAsync(
        int routeId,
        int userId
    )
    {
        if (routeId <= 0)
        {
            throw new Exception(
                "Geçerli bir güzergah seçilmelidir."
            );
        }

        if (userId <= 0)
        {
            throw new Exception(
                "Kullanıcı bilgisi bulunamadı."
            );
        }

        var wasRunning =
            _runningSimulations.TryRemove(
                routeId,
                out var cancellationTokenSource
            );

        if (cancellationTokenSource != null)
        {
            await cancellationTokenSource
                .CancelAsync();

            cancellationTokenSource.Dispose();
        }

        await using var scope =
            _scopeFactory.CreateAsyncScope();

        var context =
            scope.ServiceProvider
                .GetRequiredService<AppDbContext>();

        var simulation =
            await context.VehicleSimulations
                .Where(currentSimulation =>
                    currentSimulation.RouteId == routeId &&
                    currentSimulation.IsRunning &&
                    !currentSimulation.IsDeleted
                )
                .OrderByDescending(currentSimulation =>
                    currentSimulation.StartedDate
                )
                .FirstOrDefaultAsync();

        if (simulation == null)
        {
            if (!wasRunning)
            {
                throw new Exception(
                    "Bu güzergah için çalışan bir simülasyon bulunmuyor."
                );
            }

            return new
            {
                message =
                    "Araç simülasyonu durduruldu.",

                routeId,

                isRunning = false
            };
        }

        simulation.IsRunning = false;
        simulation.FinishedDate =
            DateTime.UtcNow;

        simulation.LastUpdatedDate =
            DateTime.UtcNow;

        await context.SaveChangesAsync();

        var routeName =
            await context.Routes
                .Where(route =>
                    route.Id == routeId
                )
                .Select(route => route.Name)
                .FirstOrDefaultAsync()
            ?? "";

        await SendVehiclePositionAsync(
            simulationId: simulation.Id,
            routeId: routeId,
            routeName: routeName,
            longitude:
                simulation.CurrentLongitude,
            latitude:
                simulation.CurrentLatitude,
            progressPercent:
                simulation.ProgressPercent,
            isRunning: false,
            currentSpeedKmh: 0,
            maximumSpeedKmh: MaximumSpeedKmh,
            nextStopName: null,
            distanceToNextStopMeters: null,
            isWaitingAtStop: false,
            vehicleStatus: "Durduruldu"
        );

        return new
        {
            message =
                "Araç simülasyonu durduruldu.",

            simulationId = simulation.Id,

            routeId,

            isRunning = false,

            progressPercent =
                simulation.ProgressPercent
        };
    }

    public async Task<object?> GetStatusAsync(
    int routeId
)
{
    if (routeId <= 0)
    {
        return null;
    }

    await using var scope =
        _scopeFactory.CreateAsyncScope();

    var context =
        scope.ServiceProvider
            .GetRequiredService<AppDbContext>();

    var simulation =
        await context.VehicleSimulations
            .Where(currentSimulation =>
                currentSimulation.RouteId == routeId &&
                currentSimulation.IsActive &&
                !currentSimulation.IsDeleted
            )
            .OrderByDescending(currentSimulation =>
                currentSimulation.StartedDate
            )
            .FirstOrDefaultAsync();

    if (simulation == null)
    {
        return null;
    }

    /*
     * Veritabanında çalışıyor görünüyor fakat uygulama
     * belleğinde çalışan simülasyon bulunmuyorsa backend
     * yeniden başlatılmış veya simülasyon yarıda kalmıştır.
     *
     * Bu durumda simülasyonu başlangıç konumuna sıfırlarız.
     */
    var isActuallyRunning =
        _runningSimulations.ContainsKey(routeId);

    if (simulation.IsRunning && !isActuallyRunning)
    {
        var route =
            await context.Routes
                .AsNoTracking()
                .FirstOrDefaultAsync(currentRoute =>
                    currentRoute.Id == routeId &&
                    currentRoute.IsActive &&
                    !currentRoute.IsDeleted
                );

        if (
            route != null &&
            !string.IsNullOrWhiteSpace(route.RouteWkt)
        )
        {
            var routeLine =
                ReadRouteLineString(route.RouteWkt);

            if (routeLine.NumPoints > 0)
            {
                var firstCoordinate =
                    routeLine.GetCoordinateN(0);

                simulation.CurrentLongitude =
                    firstCoordinate.X;

                simulation.CurrentLatitude =
                    firstCoordinate.Y;
            }
        }

        simulation.IsRunning = false;
        simulation.ProgressPercent = 0;
        simulation.CurrentCoordinateIndex = 0;
        simulation.FinishedDate = DateTime.UtcNow;
        simulation.LastUpdatedDate = DateTime.UtcNow;

        await context.SaveChangesAsync();
    }

    var routeName =
        await context.Routes
            .AsNoTracking()
            .Where(route => route.Id == routeId)
            .Select(route => route.Name)
            .FirstOrDefaultAsync()
        ?? "";

    var startedByUsername =
        await context.Users
            .AsNoTracking()
            .Where(user =>
                user.Id == simulation.StartedByUserId
            )
            .Select(user => user.Username)
            .FirstOrDefaultAsync()
        ?? "";

    return new
    {
        simulation.Id,
        simulation.RouteId,

        RouteName = routeName,

        simulation.StartedByUserId,

        StartedByUsername =
            startedByUsername,

        simulation.IsRunning,
        simulation.ProgressPercent,
        simulation.CurrentLongitude,
        simulation.CurrentLatitude,
        simulation.CurrentCoordinateIndex,
        simulation.TotalCoordinateCount,
        simulation.StartedDate,
        simulation.FinishedDate,
        simulation.LastUpdatedDate
    };
}

    private async Task RunSimulationAsync(
        int simulationId,
        int routeId,
        string routeName,
        LineString routeLine,
        IReadOnlyList<SimulationStop> stops,
        CancellationToken cancellationToken
    )
    {
        try
        {
            var totalRouteDistanceMeters =
                CalculateLineLengthMeters(routeLine);

            if (totalRouteDistanceMeters <= 0)
            {
                throw new Exception(
                    "Güzergah uzunluğu hesaplanamadı."
                );
            }

            var tickSeconds =
                SimulationDelayMilliseconds / 1000.0;

            var maximumSpeedMetersPerSecond =
                MaximumSpeedKmh / 3.6;

            var currentDistanceMeters = 0.0;
            var currentSpeedMetersPerSecond = 0.0;
            var nextStopIndex = 0;

            /*
             * Başlangıç noktasına çok yakın olan ilk durak,
             * aracın kalkış yaptığı durak kabul edilir.
             */
            while (nextStopIndex < stops.Count &&
                   stops[nextStopIndex].RouteDistanceMeters <= 15.0)
            {
                nextStopIndex++;
            }

            while (currentDistanceMeters <
                   totalRouteDistanceMeters)
            {
                cancellationToken
                    .ThrowIfCancellationRequested();

                var nextStop = nextStopIndex < stops.Count
                    ? stops[nextStopIndex]
                    : null;

                var targetDistanceMeters =
                    nextStop?.RouteDistanceMeters
                    ?? totalRouteDistanceMeters;

                var distanceToTargetMeters = Math.Max(
                    0,
                    targetDistanceMeters -
                    currentDistanceMeters
                );

                var targetSpeedMetersPerSecond =
                    maximumSpeedMetersPerSecond;

                if (distanceToTargetMeters <=
                    StopApproachDistanceMeters)
                {
                    targetSpeedMetersPerSecond = Math.Min(
                        maximumSpeedMetersPerSecond,
                        Math.Sqrt(
                            2 *
                            BrakingMetersPerSecondSquared *
                            Math.Max(
                                0,
                                distanceToTargetMeters -
                                StopArrivalToleranceMeters
                            ) /
                            SimulationTimeScale
                        )
                    );
                }

                if (currentSpeedMetersPerSecond <
                    targetSpeedMetersPerSecond)
                {
                    currentSpeedMetersPerSecond = Math.Min(
                        targetSpeedMetersPerSecond,
                        currentSpeedMetersPerSecond +
                        AccelerationMetersPerSecondSquared *
                        tickSeconds
                    );
                }
                else
                {
                    currentSpeedMetersPerSecond = Math.Max(
                        targetSpeedMetersPerSecond,
                        currentSpeedMetersPerSecond -
                        BrakingMetersPerSecondSquared *
                        tickSeconds
                    );
                }

                var movementMeters =
                    currentSpeedMetersPerSecond *
                    tickSeconds *
                    SimulationTimeScale;

                movementMeters = Math.Min(
                    movementMeters,
                    distanceToTargetMeters
                );

                currentDistanceMeters = Math.Min(
                    totalRouteDistanceMeters,
                    currentDistanceMeters +
                    movementMeters
                );

                var reachedTarget =
                    distanceToTargetMeters <=
                    StopArrivalToleranceMeters ||
                    targetDistanceMeters -
                    currentDistanceMeters <=
                    StopArrivalToleranceMeters;

                if (reachedTarget)
                {
                    currentDistanceMeters =
                        targetDistanceMeters;

                    currentSpeedMetersPerSecond = 0;
                }

                var fraction = Math.Clamp(
                    currentDistanceMeters /
                    totalRouteDistanceMeters,
                    0,
                    1
                );

                var coordinate =
                    InterpolateCoordinateByMeters(
                        routeLine,
                        currentDistanceMeters
                    );

                var progressPercent = Math.Round(
                    fraction * 100,
                    2
                );

                var currentCoordinateIndex =
                    (int)Math.Round(
                        fraction *
                        Math.Max(
                            0,
                            routeLine.NumPoints - 1
                        )
                    );

                var isRouteFinished =
                    currentDistanceMeters >=
                    totalRouteDistanceMeters - 0.1;

                var isWaitingAtStop =
                    nextStop != null &&
                    reachedTarget;

                var vehicleStatus = isRouteFinished
                    ? "Güzergah tamamlandı"
                    : isWaitingAtStop
                        ? "Durakta bekliyor"
                        : distanceToTargetMeters <=
                          StopApproachDistanceMeters
                            ? "Durağa yaklaşıyor"
                            : currentSpeedMetersPerSecond <
                              maximumSpeedMetersPerSecond - 0.1
                                ? "Hızlanıyor"
                                : "Hareket ediyor";

                await UpdateSimulationAsync(
                    simulationId,
                    coordinate,
                    progressPercent,
                    currentCoordinateIndex,
                    isRunning: !isRouteFinished
                );

                await SendVehiclePositionAsync(
                    simulationId,
                    routeId,
                    routeName,
                    coordinate.X,
                    coordinate.Y,
                    progressPercent,
                    isRunning: !isRouteFinished,
                    currentSpeedKmh: Math.Round(
                        currentSpeedMetersPerSecond * 3.6,
                        1
                    ),
                    maximumSpeedKmh: MaximumSpeedKmh,
                    nextStopName: nextStop?.Name,
                    distanceToNextStopMeters:
                        nextStop == null
                            ? null
                            : Math.Round(
                                Math.Max(
                                    0,
                                    nextStop.RouteDistanceMeters -
                                    currentDistanceMeters
                                ),
                                1
                            ),
                    isWaitingAtStop,
                    vehicleStatus
                );

                if (isRouteFinished)
                {
                    break;
                }

              if (isWaitingAtStop)
{
    var waitingTickCount =
        (StopWaitingSeconds * 1000) /
        SimulationDelayMilliseconds;

    for (var waitingTick = 0;
         waitingTick < waitingTickCount;
         waitingTick++)
    {
        cancellationToken.ThrowIfCancellationRequested();

        await SendVehiclePositionAsync(
            simulationId: simulationId,
            routeId: routeId,
            routeName: routeName,
            longitude: coordinate.X,
            latitude: coordinate.Y,
            progressPercent: progressPercent,
            isRunning: true,
            currentSpeedKmh: 0,
            maximumSpeedKmh: MaximumSpeedKmh,
            nextStopName: nextStop?.Name,
            distanceToNextStopMeters: 0,
            isWaitingAtStop: true,
            vehicleStatus:
                $"Durakta bekliyor ({StopWaitingSeconds} sn)"
        );

        await Task.Delay(
            SimulationDelayMilliseconds,
            cancellationToken
        );
    }

    nextStopIndex++;
    continue;
}
                await Task.Delay(
                    SimulationDelayMilliseconds,
                    cancellationToken
                );
            }
        }
        catch (OperationCanceledException)
        {
            _logger.LogInformation(
                "Araç simülasyonu kullanıcı tarafından durduruldu. RouteId: {RouteId}",
                routeId
            );
        }
        catch (Exception ex)
        {
            _logger.LogError(
                ex,
                "Araç simülasyonu sırasında hata oluştu. RouteId: {RouteId}",
                routeId
            );

            await MarkSimulationStoppedAsync(
                simulationId
            );
        }
        finally
        {
            if (_runningSimulations.TryRemove(
                    routeId,
                    out var cancellationTokenSource))
            {
                cancellationTokenSource.Dispose();
            }
        }
    }

    private async Task UpdateSimulationAsync(
        int simulationId,
        Coordinate coordinate,
        double progressPercent,
        int currentStep,
        bool isRunning
    )
    {
        await using var scope =
            _scopeFactory.CreateAsyncScope();

        var context =
            scope.ServiceProvider
                .GetRequiredService<AppDbContext>();

        var simulation =
            await context.VehicleSimulations
                .FirstOrDefaultAsync(currentSimulation =>
                    currentSimulation.Id ==
                    simulationId
                );

        if (simulation == null)
        {
            return;
        }

        simulation.CurrentLongitude =
            coordinate.X;

        simulation.CurrentLatitude =
            coordinate.Y;

        simulation.ProgressPercent =
            progressPercent;

        simulation.CurrentCoordinateIndex =
            currentStep;

        simulation.IsRunning =
            isRunning;

        simulation.LastUpdatedDate =
            DateTime.UtcNow;

        if (!isRunning)
        {
            simulation.FinishedDate =
                DateTime.UtcNow;
        }

        await context.SaveChangesAsync();
    }

    private async Task MarkSimulationStoppedAsync(
        int simulationId
    )
    {
        await using var scope =
            _scopeFactory.CreateAsyncScope();

        var context =
            scope.ServiceProvider
                .GetRequiredService<AppDbContext>();

        var simulation =
            await context.VehicleSimulations
                .FirstOrDefaultAsync(currentSimulation =>
                    currentSimulation.Id ==
                    simulationId
                );

        if (simulation == null)
        {
            return;
        }

        simulation.IsRunning = false;
        simulation.FinishedDate =
            DateTime.UtcNow;

        simulation.LastUpdatedDate =
            DateTime.UtcNow;

        await context.SaveChangesAsync();
    }

    private async Task SendVehiclePositionAsync(
        int simulationId,
        int routeId,
        string routeName,
        double longitude,
        double latitude,
        double progressPercent,
        bool isRunning,
        double currentSpeedKmh,
        double maximumSpeedKmh,
        string? nextStopName,
        double? distanceToNextStopMeters,
        bool isWaitingAtStop,
        string vehicleStatus
    )
    {
        await _hubContext.Clients
            .Group(GetRouteGroupName(routeId))
            .SendAsync(
                "VehiclePositionUpdated",
                new
                {
                    simulationId,
                    routeId,
                    routeName,
                    longitude,
                    latitude,
                    progressPercent,
                    isRunning,
                    currentSpeedKmh,
                    maximumSpeedKmh,
                    nextStopName,
                    distanceToNextStopMeters,
                    isWaitingAtStop,
                    vehicleStatus,
                    updatedDate = DateTime.UtcNow
                }
            );
    }

    private static LineString ReadRouteLineString(
        string routeWkt
    )
    {
        try
        {
            var wktReader =
                new WKTReader();

            var geometry =
                wktReader.Read(routeWkt);

            if (geometry is not LineString lineString)
            {
                throw new Exception(
                    "Güzergah geometrisi LineString formatında değil."
                );
            }

            lineString.SRID = 4326;

            return lineString;
        }
        catch (ParseException)
        {
            throw new Exception(
                "Güzergah geometrisi geçerli WKT formatında değil."
            );
        }
    }

    /*
     * LineString üzerinde yüzdeye göre ara koordinat
     * hesaplar.
     *
     * Örneğin:
     *
     * fraction = 0.00 → ilk nokta
     * fraction = 0.50 → rotanın ortası
     * fraction = 1.00 → son nokta
     */
    private static Coordinate InterpolateCoordinate(
        LineString lineString,
        double fraction
    )
    {
        fraction = Math.Clamp(
            fraction,
            0,
            1
        );

        var coordinates =
            lineString.Coordinates;

        if (coordinates.Length == 0)
        {
            throw new Exception(
                "Güzergah üzerinde koordinat bulunamadı."
            );
        }

        if (coordinates.Length == 1 ||
            fraction <= 0)
        {
            return new Coordinate(
                coordinates[0].X,
                coordinates[0].Y
            );
        }

        if (fraction >= 1)
        {
            var lastCoordinate =
                coordinates[^1];

            return new Coordinate(
                lastCoordinate.X,
                lastCoordinate.Y
            );
        }

        var segmentLengths =
            new double[
                coordinates.Length - 1
            ];

        var totalLength = 0.0;

        for (var index = 0;
             index < coordinates.Length - 1;
             index++)
        {
            var segmentLength =
                coordinates[index]
                    .Distance(
                        coordinates[index + 1]
                    );

            segmentLengths[index] =
                segmentLength;

            totalLength += segmentLength;
        }

        if (totalLength <= 0)
        {
            return new Coordinate(
                coordinates[0].X,
                coordinates[0].Y
            );
        }

        var targetLength =
            totalLength * fraction;

        var traversedLength = 0.0;

        for (var index = 0;
             index < segmentLengths.Length;
             index++)
        {
            var segmentLength =
                segmentLengths[index];

            if (traversedLength +
                segmentLength >=
                targetLength)
            {
                var start =
                    coordinates[index];

                var end =
                    coordinates[index + 1];

                if (segmentLength <= 0)
                {
                    return new Coordinate(
                        start.X,
                        start.Y
                    );
                }

                var remainingLength =
                    targetLength -
                    traversedLength;

                var segmentFraction =
                    remainingLength /
                    segmentLength;

                var longitude =
                    start.X +
                    ((end.X - start.X) *
                     segmentFraction);

                var latitude =
                    start.Y +
                    ((end.Y - start.Y) *
                     segmentFraction);

                return new Coordinate(
                    longitude,
                    latitude
                );
            }

            traversedLength +=
                segmentLength;
        }

        var finalCoordinate =
            coordinates[^1];

        return new Coordinate(
            finalCoordinate.X,
            finalCoordinate.Y
        );
    }

    private static IReadOnlyList<SimulationStop>
        BuildSimulationStops(
            LineString routeLine,
            IEnumerable<Stop> stops
        )
    {
        return stops
            .Where(stop => stop.Geometry != null)
            .Select(stop => new SimulationStop(
                stop.Id,
                stop.Name,
                FindNearestRouteDistanceMeters(
                    routeLine,
                    stop.Geometry.Coordinate
                )
            ))
            .OrderBy(stop => stop.RouteDistanceMeters)
            .ToList();
    }

    private static double CalculateLineLengthMeters(
        LineString lineString
    )
    {
        var coordinates = lineString.Coordinates;
        var totalMeters = 0.0;

        for (var index = 0;
             index < coordinates.Length - 1;
             index++)
        {
            totalMeters += HaversineDistanceMeters(
                coordinates[index],
                coordinates[index + 1]
            );
        }

        return totalMeters;
    }

    private static Coordinate
        InterpolateCoordinateByMeters(
            LineString lineString,
            double targetDistanceMeters
        )
    {
        var coordinates = lineString.Coordinates;

        if (coordinates.Length == 0)
        {
            throw new Exception(
                "Güzergah üzerinde koordinat bulunamadı."
            );
        }

        if (targetDistanceMeters <= 0)
        {
            return new Coordinate(
                coordinates[0].X,
                coordinates[0].Y
            );
        }

        var traversedMeters = 0.0;

        for (var index = 0;
             index < coordinates.Length - 1;
             index++)
        {
            var start = coordinates[index];
            var end = coordinates[index + 1];

            var segmentMeters =
                HaversineDistanceMeters(start, end);

            if (segmentMeters <= 0)
            {
                continue;
            }

            if (traversedMeters + segmentMeters >=
                targetDistanceMeters)
            {
                var segmentFraction = Math.Clamp(
                    (targetDistanceMeters -
                     traversedMeters) /
                    segmentMeters,
                    0,
                    1
                );

                return new Coordinate(
                    start.X +
                    (end.X - start.X) *
                    segmentFraction,
                    start.Y +
                    (end.Y - start.Y) *
                    segmentFraction
                );
            }

            traversedMeters += segmentMeters;
        }

        var last = coordinates[^1];
        return new Coordinate(last.X, last.Y);
    }

    private static double FindNearestRouteDistanceMeters(
        LineString routeLine,
        Coordinate point
    )
    {
        var coordinates = routeLine.Coordinates;
        var bestDistanceSquared = double.MaxValue;
        var bestRouteDistanceMeters = 0.0;
        var traversedMeters = 0.0;

        for (var index = 0;
             index < coordinates.Length - 1;
             index++)
        {
            var start = coordinates[index];
            var end = coordinates[index + 1];
            var segmentMeters =
                HaversineDistanceMeters(start, end);

            var referenceLatitudeRadians =
                ((start.Y + end.Y + point.Y) / 3.0) *
                Math.PI / 180.0;

            var longitudeScale =
                Math.Cos(referenceLatitudeRadians);

            var startX = start.X * longitudeScale;
            var startY = start.Y;
            var endX = end.X * longitudeScale;
            var endY = end.Y;
            var pointX = point.X * longitudeScale;
            var pointY = point.Y;

            var dx = endX - startX;
            var dy = endY - startY;
            var denominator = dx * dx + dy * dy;

            var projection = denominator <= 0
                ? 0
                : ((pointX - startX) * dx +
                   (pointY - startY) * dy) /
                  denominator;

            projection = Math.Clamp(projection, 0, 1);

            var projectedX = startX + dx * projection;
            var projectedY = startY + dy * projection;
            var distanceX = pointX - projectedX;
            var distanceY = pointY - projectedY;
            var distanceSquared =
                distanceX * distanceX +
                distanceY * distanceY;

            if (distanceSquared < bestDistanceSquared)
            {
                bestDistanceSquared = distanceSquared;
                bestRouteDistanceMeters =
                    traversedMeters +
                    segmentMeters * projection;
            }

            traversedMeters += segmentMeters;
        }

        return bestRouteDistanceMeters;
    }

    private static double HaversineDistanceMeters(
        Coordinate first,
        Coordinate second
    )
    {
        const double earthRadiusMeters = 6_371_000.0;

        var latitude1 = first.Y * Math.PI / 180.0;
        var latitude2 = second.Y * Math.PI / 180.0;
        var latitudeDifference =
            (second.Y - first.Y) *
            Math.PI / 180.0;
        var longitudeDifference =
            (second.X - first.X) *
            Math.PI / 180.0;

        var a =
            Math.Sin(latitudeDifference / 2) *
            Math.Sin(latitudeDifference / 2) +
            Math.Cos(latitude1) *
            Math.Cos(latitude2) *
            Math.Sin(longitudeDifference / 2) *
            Math.Sin(longitudeDifference / 2);

        var c = 2 * Math.Atan2(
            Math.Sqrt(a),
            Math.Sqrt(1 - a)
        );

        return earthRadiusMeters * c;
    }

    private static string GetRouteGroupName(
        int routeId
    )
    {
        return $"route-{routeId}";
    }
}