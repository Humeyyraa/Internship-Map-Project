using MapApi.Data;
using MapApi.DTOs;
using Microsoft.EntityFrameworkCore;
using NetTopologySuite.Geometries;
using NetTopologySuite.IO;
using TransportRoute = MapApi.Models.Route;

namespace MapApi.Services;

public class TransitRouteService : ITransitRouteService
{
    private readonly AppDbContext _context;
    private readonly ILogger<TransitRouteService> _logger;

    /*
     * Ortalama yürüme hızı:
     * yaklaşık 5 km/sa.
     */
    private const double WalkingSpeedMetersPerSecond = 1.4;

    /*
     * Şehir içi otobüs ortalama hızı.
     *
     * Duraklamalar ve trafik hesaba katılarak
     * yaklaşık 30 km/sa kabul edilmiştir.
     */
    private const double BusSpeedMetersPerSecond = 8.33;

    /*
     * Kullanıcının otobüsü ortalama bekleme süresi.
     */
    private const double EstimatedWaitingSeconds = 300;

    /*
     * Kuş uçuşu mesafe ile gerçek yürüme mesafesi
     * arasındaki yaklaşık fark.
     */
    private const double WalkingDetourFactor = 1.20;

    /*
     * Performans için her noktada en yakın
     * belirli sayıda durak değerlendirilir.
     */
    private const int MaximumCandidateStopCount = 10;

    public TransitRouteService(
        AppDbContext context,
        ILogger<TransitRouteService> logger
    )
    {
        _context = context;
        _logger = logger;
    }

    public async Task<List<TransitRouteResultDto>> PlanRouteAsync(
        TransitRouteRequestDto request,
        CancellationToken cancellationToken = default
    )
    {
        ValidateRequest(request);

        var maximumWalkingDistance =
            Math.Clamp(
                request.MaximumWalkingDistanceMeters,
                100,
                5000
            );

        var alternativeCount =
            Math.Clamp(
                request.AlternativeCount,
                1,
                5
            );

        var startPoint = CreatePoint(
            request.StartLongitude,
            request.StartLatitude
        );

        var endPoint = CreatePoint(
            request.EndLongitude,
            request.EndLatitude
        );

        var routes = await _context.Routes
            .AsNoTracking()
            .Where(route =>
                route.IsActive &&
                !route.IsDeleted
            )
            .Include(route => route.Stops.Where(stop =>
                stop.IsActive &&
                !stop.IsDeleted
            ))
            .ToListAsync(cancellationToken);

        if (routes.Count == 0)
        {
            return new List<TransitRouteResultDto>();
        }

        var alternatives =
            new List<TransitRouteResultDto>();

        foreach (var route in routes)
        {
            cancellationToken.ThrowIfCancellationRequested();

            try
            {
                var routeAlternatives =
    BuildRouteAlternatives(
        route,
        startPoint,
        endPoint,
        maximumWalkingDistance
    );

_logger.LogInformation(
    "Transit rota kontrolü: RouteId={RouteId}, RouteName={RouteName}, StopCount={StopCount}, AlternativeCount={AlternativeCount}, MaximumWalkingDistance={MaximumWalkingDistance}",
    route.Id,
    route.Name,
    route.Stops.Count,
    routeAlternatives.Count,
    maximumWalkingDistance
);

alternatives.AddRange(routeAlternatives);
            }
            catch (Exception exception)
            {
                /*
                 * Bir rota geometrisi bozuksa bütün
                 * planlama işlemini durdurmayız.
                 */
                _logger.LogWarning(
                    exception,
                    "Toplu taşıma güzergahı değerlendirilemedi. RouteId: {RouteId}",
                    route.Id
                );
            }
        }

        var result = alternatives
            .OrderBy(alternative => alternative.Score)
            .ThenBy(alternative =>
                alternative.TotalDurationSeconds
            )
            .ThenBy(alternative =>
                alternative.TotalWalkingDistanceMeters
            )
            .Take(alternativeCount)
            .ToList();

        for (var index = 0;
             index < result.Count;
             index++)
        {
            result[index].AlternativeIndex = index;
        }

        return result;
    }

    private static List<TransitRouteResultDto>
        BuildRouteAlternatives(
            TransportRoute route,
            Point startPoint,
            Point endPoint,
            double maximumWalkingDistance
        )
    {
        var orderedStops = route.Stops
            .Where(stop =>
                stop.Geometry != null &&
                !stop.Geometry.IsEmpty
            )
            .OrderBy(stop => stop.OrderNumber)
            .ToList();

        if (orderedStops.Count < 2)
        {
            return new List<TransitRouteResultDto>();
        }

        /*
         * Başlangıca yürüme mesafesinde bulunan
         * en yakın biniş durakları.
         */
        var boardingCandidates = orderedStops
            .Select((stop, index) => new StopCandidate
            {
                Stop = stop,
                StopIndex = index,
                DirectDistanceMeters =
                    CalculateDistanceMeters(
                        startPoint.Coordinate,
                        stop.Geometry.Coordinate
                    )
            })
            .Where(candidate =>
                candidate.DirectDistanceMeters <=
                maximumWalkingDistance
            )
            .OrderBy(candidate =>
                candidate.DirectDistanceMeters
            )
            .Take(MaximumCandidateStopCount)
            .ToList();

        /*
         * Varışa yürüme mesafesinde bulunan
         * en yakın iniş durakları.
         */
        var alightingCandidates = orderedStops
            .Select((stop, index) => new StopCandidate
            {
                Stop = stop,
                StopIndex = index,
                DirectDistanceMeters =
                    CalculateDistanceMeters(
                        stop.Geometry.Coordinate,
                        endPoint.Coordinate
                    )
            })
            .Where(candidate =>
                candidate.DirectDistanceMeters <=
                maximumWalkingDistance
            )
            .OrderBy(candidate =>
                candidate.DirectDistanceMeters
            )
            .Take(MaximumCandidateStopCount)
            .ToList();

        if (boardingCandidates.Count == 0 ||
            alightingCandidates.Count == 0)
        {
            return new List<TransitRouteResultDto>();
        }

        var routeCoordinates =
            ReadRouteCoordinates(route.RouteWkt);

        var results =
            new List<TransitRouteResultDto>();

        foreach (var boardingCandidate
                 in boardingCandidates)
        {
            foreach (var alightingCandidate
                     in alightingCandidates)
            {
                /*
                 * Biniş durağı, iniş durağından önce
                 * gelmelidir. Bu kontrol ters yöndeki
                 * yolculukları engeller.
                 */
               if (boardingCandidate.StopIndex ==
    alightingCandidate.StopIndex)
{
    continue;
}

                var result = BuildAlternative(
                    route,
                    boardingCandidate,
                    alightingCandidate,
                    startPoint,
                    endPoint,
                    routeCoordinates
                );

                if (result != null)
                {
                    results.Add(result);
                }
            }
        }

        return results;
    }

    private static TransitRouteResultDto? BuildAlternative(
        TransportRoute route,
        StopCandidate boardingCandidate,
        StopCandidate alightingCandidate,
        Point startPoint,
        Point endPoint,
        IReadOnlyList<Coordinate> routeCoordinates
    )
    {
        var boardingStop =
            boardingCandidate.Stop;

        var alightingStop =
            alightingCandidate.Stop;

        /*
         * Düz mesafeyi gerçek yürüme yollarına
         * yaklaştırmak için katsayı uygulanır.
         */
        var firstWalkingDistance =
            boardingCandidate.DirectDistanceMeters *
            WalkingDetourFactor;

        var lastWalkingDistance =
            alightingCandidate.DirectDistanceMeters *
            WalkingDetourFactor;

        var firstWalkingDuration =
            firstWalkingDistance /
            WalkingSpeedMetersPerSecond;

        var lastWalkingDuration =
            lastWalkingDistance /
            WalkingSpeedMetersPerSecond;

        var busCoordinates =
            ExtractRouteSection(
                routeCoordinates,
                boardingStop.Geometry.Coordinate,
                alightingStop.Geometry.Coordinate
            );

        /*
         * RouteWkt yoksa veya okunamazsa durak
         * koordinatlarından basit bir çizgi oluşturulur.
         */
        if (busCoordinates.Count < 2)
        {
            busCoordinates =
                new List<Coordinate>
                {
                    boardingStop.Geometry.Coordinate,
                    alightingStop.Geometry.Coordinate
                };
        }

        var busDistance =
            CalculateLineDistanceMeters(
                busCoordinates
            );

        if (busDistance <= 0)
        {
            return null;
        }

        var busDuration =
            busDistance /
            BusSpeedMetersPerSecond;

        var totalWalkingDistance =
            firstWalkingDistance +
            lastWalkingDistance;

        var totalWalkingDuration =
            firstWalkingDuration +
            lastWalkingDuration;

        var totalDistance =
            totalWalkingDistance +
            busDistance;

        var totalDuration =
            totalWalkingDuration +
            EstimatedWaitingSeconds +
            busDuration;

        /*
         * Ağırlıklı maliyet fonksiyonu.
         *
         * Yürüme süresi normal süreden daha ağır
         * cezalandırılır. Böylece algoritma yalnızca
         * birkaç dakika kısa olduğu için kullanıcıyı
         * gereksiz uzun yürütmez.
         *
         * Ayrıca geçilen durak sayısına küçük bir
         * konfor cezası uygulanır.
         */
      var passedStopCount =
    Math.Max(
        1,
        Math.Abs(
            alightingCandidate.StopIndex -
            boardingCandidate.StopIndex
        )
    );

        var walkingPenalty =
            totalWalkingDuration * 0.75;

        var stopPenalty =
            passedStopCount * 8;

        var score =
            totalDuration +
            walkingPenalty +
            stopPenalty;

        return new TransitRouteResultDto
        {
            Success = true,

            Message =
                $"{boardingStop.Name} durağından bin, " +
                $"{alightingStop.Name} durağında in.",

            TotalDistanceMeters =
                totalDistance,

            TotalDurationSeconds =
                totalDuration,

            TotalWalkingDistanceMeters =
                totalWalkingDistance,

            TotalWalkingDurationSeconds =
                totalWalkingDuration,

            TotalBusDistanceMeters =
                busDistance,

            TotalBusDurationSeconds =
                busDuration,

            EstimatedWaitingSeconds =
                EstimatedWaitingSeconds,

            TransferCount = 0,

            Score = score,

            BoardingStopId =
                boardingStop.Id,

            BoardingStopName =
                boardingStop.Name,

            AlightingStopId =
                alightingStop.Id,

            AlightingStopName =
                alightingStop.Name,

            RouteId =
                route.Id,

            RouteName =
                route.Name,

            RouteColor =
                route.Color,

            Segments =
                new List<TransitRouteSegmentDto>
                {
                    CreateFirstWalkingSegment(
                        startPoint,
                        boardingStop
                    ),

                    CreateBusSegment(
                        route,
                        boardingStop,
                        alightingStop,
                        busCoordinates,
                        busDistance,
                        busDuration
                    ),

                    CreateLastWalkingSegment(
                        alightingStop,
                        endPoint
                    )
                }
        };
    }

    private static TransitRouteSegmentDto
        CreateFirstWalkingSegment(
            Point startPoint,
            MapApi.Models.Stop boardingStop
        )
    {
        var directDistance =
            CalculateDistanceMeters(
                startPoint.Coordinate,
                boardingStop.Geometry.Coordinate
            );

        var distance =
            directDistance *
            WalkingDetourFactor;

        return new TransitRouteSegmentDto
        {
            Type = "WALKING",

            OrderNumber = 1,

            Instruction =
                $"{boardingStop.Name} durağına yürü.",

            FromName = "Başlangıç",

            ToName = boardingStop.Name,

            DistanceMeters = distance,

            DurationSeconds =
                distance /
                WalkingSpeedMetersPerSecond,

            ToStopId = boardingStop.Id,

            Coordinates =
                new List<double[]>
                {
                    ToCoordinateArray(
                        startPoint.Coordinate
                    ),

                    ToCoordinateArray(
                        boardingStop
                            .Geometry
                            .Coordinate
                    )
                }
        };
    }

    private static TransitRouteSegmentDto
        CreateBusSegment(
            TransportRoute route,
            MapApi.Models.Stop boardingStop,
            MapApi.Models.Stop alightingStop,
            IReadOnlyList<Coordinate> coordinates,
            double distance,
            double duration
        )
    {
        return new TransitRouteSegmentDto
        {
            Type = "BUS",

            OrderNumber = 2,

            Instruction =
                $"{route.Name} otobüsüne bin. " +
                $"{alightingStop.Name} durağında in.",

            FromName = boardingStop.Name,

            ToName = alightingStop.Name,

            DistanceMeters = distance,

            DurationSeconds = duration,

            RouteId = route.Id,

            RouteName = route.Name,

            RouteColor = route.Color,

            FromStopId = boardingStop.Id,

            ToStopId = alightingStop.Id,

            Coordinates = coordinates
                .Select(ToCoordinateArray)
                .ToList()
        };
    }

    private static TransitRouteSegmentDto
        CreateLastWalkingSegment(
            MapApi.Models.Stop alightingStop,
            Point endPoint
        )
    {
        var directDistance =
            CalculateDistanceMeters(
                alightingStop.Geometry.Coordinate,
                endPoint.Coordinate
            );

        var distance =
            directDistance *
            WalkingDetourFactor;

        return new TransitRouteSegmentDto
        {
            Type = "WALKING",

            OrderNumber = 3,

            Instruction =
                $"{alightingStop.Name} durağından " +
                "varış noktasına yürü.",

            FromName = alightingStop.Name,

            ToName = "Varış",

            DistanceMeters = distance,

            DurationSeconds =
                distance /
                WalkingSpeedMetersPerSecond,

            FromStopId = alightingStop.Id,

            Coordinates =
                new List<double[]>
                {
                    ToCoordinateArray(
                        alightingStop
                            .Geometry
                            .Coordinate
                    ),

                    ToCoordinateArray(
                        endPoint.Coordinate
                    )
                }
        };
    }

    private static List<Coordinate>
        ReadRouteCoordinates(string? routeWkt)
    {
        if (string.IsNullOrWhiteSpace(routeWkt))
        {
            return new List<Coordinate>();
        }

        try
        {
            var reader = new WKTReader();

            var geometry =
                reader.Read(routeWkt);

            if (geometry is LineString lineString)
            {
                return lineString.Coordinates
                    .Select(coordinate =>
                        new Coordinate(
                            coordinate.X,
                            coordinate.Y
                        )
                    )
                    .ToList();
            }

            if (geometry is MultiLineString multiLine)
            {
                var coordinates =
                    new List<Coordinate>();

                for (var index = 0;
                     index < multiLine.NumGeometries;
                     index++)
                {
                    if (multiLine.GetGeometryN(index)
                        is not LineString part)
                    {
                        continue;
                    }

                    coordinates.AddRange(
                        part.Coordinates.Select(
                            coordinate =>
                                new Coordinate(
                                    coordinate.X,
                                    coordinate.Y
                                )
                        )
                    );
                }

                return coordinates;
            }
        }
        catch
        {
            /*
             * Bozuk WKT durumunda duraklar arasında
             * doğrudan çizgi kullanılacaktır.
             */
        }

        return new List<Coordinate>();
    }

   private static List<Coordinate> ExtractRouteSection(
    IReadOnlyList<Coordinate> routeCoordinates,
    Coordinate boardingCoordinate,
    Coordinate alightingCoordinate
)
{
    if (routeCoordinates.Count < 2)
    {
        return new List<Coordinate>();
    }

    var boardingIndex =
        FindNearestCoordinateIndex(
            routeCoordinates,
            boardingCoordinate
        );

    var alightingIndex =
        FindNearestCoordinateIndex(
            routeCoordinates,
            alightingCoordinate
        );

    if (boardingIndex == alightingIndex)
    {
        return new List<Coordinate>
        {
            new Coordinate(
                boardingCoordinate.X,
                boardingCoordinate.Y
            ),
            new Coordinate(
                alightingCoordinate.X,
                alightingCoordinate.Y
            )
        };
    }

    var coordinates = new List<Coordinate>
    {
        new Coordinate(
            boardingCoordinate.X,
            boardingCoordinate.Y
        )
    };

    if (boardingIndex < alightingIndex)
    {
        for (
            var index = boardingIndex;
            index <= alightingIndex;
            index++
        )
        {
            coordinates.Add(
                new Coordinate(
                    routeCoordinates[index].X,
                    routeCoordinates[index].Y
                )
            );
        }
    }
    else
    {
        for (
            var index = boardingIndex;
            index >= alightingIndex;
            index--
        )
        {
            coordinates.Add(
                new Coordinate(
                    routeCoordinates[index].X,
                    routeCoordinates[index].Y
                )
            );
        }
    }

    coordinates.Add(
        new Coordinate(
            alightingCoordinate.X,
            alightingCoordinate.Y
        )
    );

    return RemoveConsecutiveDuplicates(coordinates);
}
private static int FindNearestCoordinateIndex(
    IReadOnlyList<Coordinate> coordinates,
    Coordinate target
)
{
    var nearestIndex = 0;

    var nearestDistance =
        double.PositiveInfinity;

    for (var index = 0;
         index < coordinates.Count;
         index++)
    {
        var distance =
            CalculateDistanceMeters(
                coordinates[index],
                target
            );

        if (distance < nearestDistance)
        {
            nearestDistance = distance;
            nearestIndex = index;
        }
    }

    return nearestIndex;
}

    private static int FindNearestCoordinateIndexAfter(
    IReadOnlyList<Coordinate> coordinates,
    Coordinate target,
    int startIndex
)
{
    if (coordinates.Count == 0)
    {
        return -1;
    }

    startIndex = Math.Clamp(
        startIndex,
        0,
        coordinates.Count - 1
    );

    var nearestIndex = startIndex;

    var nearestDistance =
        double.PositiveInfinity;

    for (var index = startIndex;
         index < coordinates.Count;
         index++)
    {
        var distance =
            CalculateDistanceMeters(
                coordinates[index],
                target
            );

        if (distance < nearestDistance)
        {
            nearestDistance = distance;
            nearestIndex = index;
        }
    }

    return nearestIndex;
}

    private static List<Coordinate>
        RemoveConsecutiveDuplicates(
            IReadOnlyList<Coordinate> coordinates
        )
    {
        var result =
            new List<Coordinate>();

        foreach (var coordinate in coordinates)
        {
            if (result.Count == 0)
            {
                result.Add(coordinate);
                continue;
            }

            var previous =
                result[^1];

            if (Math.Abs(previous.X - coordinate.X) <
                    0.0000001 &&
                Math.Abs(previous.Y - coordinate.Y) <
                    0.0000001)
            {
                continue;
            }

            result.Add(coordinate);
        }

        return result;
    }

    private static double CalculateLineDistanceMeters(
        IReadOnlyList<Coordinate> coordinates
    )
    {
        var totalDistance = 0.0;

        for (var index = 1;
             index < coordinates.Count;
             index++)
        {
            totalDistance +=
                CalculateDistanceMeters(
                    coordinates[index - 1],
                    coordinates[index]
                );
        }

        return totalDistance;
    }

    /*
     * Haversine algoritması.
     *
     * İki enlem-boylam koordinatı arasındaki
     * dünya yüzeyi mesafesini metre cinsinden
     * hesaplar.
     */
    private static double CalculateDistanceMeters(
        Coordinate first,
        Coordinate second
    )
    {
        const double earthRadiusMeters =
            6371000;

        var firstLatitude =
            DegreesToRadians(first.Y);

        var secondLatitude =
            DegreesToRadians(second.Y);

        var latitudeDifference =
            DegreesToRadians(
                second.Y - first.Y
            );

        var longitudeDifference =
            DegreesToRadians(
                second.X - first.X
            );

        var haversine =
            Math.Sin(latitudeDifference / 2) *
            Math.Sin(latitudeDifference / 2) +

            Math.Cos(firstLatitude) *
            Math.Cos(secondLatitude) *

            Math.Sin(longitudeDifference / 2) *
            Math.Sin(longitudeDifference / 2);

        var angularDistance =
            2 * Math.Atan2(
                Math.Sqrt(haversine),
                Math.Sqrt(1 - haversine)
            );

        return earthRadiusMeters *
               angularDistance;
    }

    private static double DegreesToRadians(
        double degrees
    )
    {
        return degrees *
               Math.PI /
               180.0;
    }

    private static Point CreatePoint(
        double longitude,
        double latitude
    )
    {
        return new Point(
            longitude,
            latitude
        )
        {
            SRID = 4326
        };
    }

    private static double[] ToCoordinateArray(
        Coordinate coordinate
    )
    {
        return new[]
        {
            coordinate.X,
            coordinate.Y
        };
    }

    private static void ValidateRequest(
        TransitRouteRequestDto request
    )
    {
        if (request == null)
        {
            throw new ArgumentException(
                "Toplu taşıma rota isteği gönderilmedi."
            );
        }

        ValidateCoordinate(
            request.StartLongitude,
            request.StartLatitude,
            "Başlangıç"
        );

        ValidateCoordinate(
            request.EndLongitude,
            request.EndLatitude,
            "Varış"
        );

        if (request.MaximumWalkingDistanceMeters <= 0)
        {
            throw new ArgumentException(
                "Maksimum yürüme mesafesi sıfırdan büyük olmalıdır."
            );
        }

        var startEndDistance =
            CalculateDistanceMeters(
                new Coordinate(
                    request.StartLongitude,
                    request.StartLatitude
                ),
                new Coordinate(
                    request.EndLongitude,
                    request.EndLatitude
                )
            );

        if (startEndDistance < 10)
        {
            throw new ArgumentException(
                "Başlangıç ve varış noktaları birbirinden farklı olmalıdır."
            );
        }
    }

    private static void ValidateCoordinate(
        double longitude,
        double latitude,
        string coordinateName
    )
    {
        if (double.IsNaN(longitude) ||
            double.IsNaN(latitude) ||
            double.IsInfinity(longitude) ||
            double.IsInfinity(latitude))
        {
            throw new ArgumentException(
                $"{coordinateName} koordinatı geçersiz."
            );
        }

        if (longitude < -180 ||
            longitude > 180 ||
            latitude < -90 ||
            latitude > 90)
        {
            throw new ArgumentException(
                $"{coordinateName} koordinatı dünya sınırlarının dışında."
            );
        }
    }

    private sealed class StopCandidate
    {
        public MapApi.Models.Stop Stop { get; set; } =
            null!;

        public int StopIndex { get; set; }

        public double DirectDistanceMeters { get; set; }
    }
}