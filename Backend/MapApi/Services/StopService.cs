using MapApi.Data;
using MapApi.DTOs;
using MapApi.Models;
using Microsoft.EntityFrameworkCore;
using NetTopologySuite.Geometries;
using NetTopologySuite.IO;

namespace MapApi.Services;

public class StopService : IStopService
{
    private readonly AppDbContext _context;

    public StopService(AppDbContext context)
    {
        _context = context;
    }

    public object GetAllStops()
    {
        var wktWriter = new WKTWriter();

        var usernames = _context.Users
            .AsNoTracking()
            .ToDictionary(
                user => user.Id,
                user => user.Username
            );

        var stops = _context.Stops
            .AsNoTracking()
            .Include(stop => stop.Route)
            .Where(stop =>
                stop.IsActive &&
                !stop.IsDeleted &&
                stop.Route != null &&
                stop.Route.IsActive &&
                !stop.Route.IsDeleted
            )
            .OrderBy(stop => stop.RouteId)
            .ThenBy(stop => stop.OrderNumber)
            .ToList()
            .Select(stop => new
            {
                stop.Id,
                stop.Name,
                stop.RouteId,

                RouteName = stop.Route?.Name ?? "",
                RouteColor = stop.Route?.Color ?? "#7c3aed",

                stop.OrderNumber,
                stop.UserId,

                Username =
                    usernames.TryGetValue(
                        stop.UserId,
                        out var stopUsername
                    )
                        ? stopUsername
                        : "",

                stop.IsActive,
                stop.IsDeleted,
                stop.CreatedDate,
                stop.ModifiedDate,

                Wkt = wktWriter.Write(stop.Geometry)
            })
            .ToList();

        return stops;
    }

    public object GetStopsByRouteId(int routeId)
    {
        var routeExists = _context.Routes
            .AsNoTracking()
            .Any(route =>
                route.Id == routeId &&
                route.IsActive &&
                !route.IsDeleted
            );

        if (!routeExists)
        {
            throw new Exception(
                "Güzergah bulunamadı."
            );
        }

        var wktWriter = new WKTWriter();

        var usernames = _context.Users
            .AsNoTracking()
            .ToDictionary(
                user => user.Id,
                user => user.Username
            );

        var stops = _context.Stops
            .AsNoTracking()
            .Where(stop =>
                stop.RouteId == routeId &&
                stop.IsActive &&
                !stop.IsDeleted
            )
            .OrderBy(stop => stop.OrderNumber)
            .ToList()
            .Select(stop => new
            {
                stop.Id,
                stop.Name,
                stop.RouteId,
                stop.OrderNumber,
                stop.UserId,

                Username =
                    usernames.TryGetValue(
                        stop.UserId,
                        out var stopUsername
                    )
                        ? stopUsername
                        : "",

                stop.IsActive,
                stop.IsDeleted,
                stop.CreatedDate,
                stop.ModifiedDate,

                Wkt = wktWriter.Write(stop.Geometry)
            })
            .ToList();

        return stops;
    }

    public object? GetStopById(int id)
    {
        var stop = _context.Stops
            .AsNoTracking()
            .Include(stop => stop.Route)
            .FirstOrDefault(stop =>
                stop.Id == id &&
                stop.IsActive &&
                !stop.IsDeleted
            );

        if (stop == null)
        {
            return null;
        }

        var stopUsername = _context.Users
            .AsNoTracking()
            .Where(user => user.Id == stop.UserId)
            .Select(user => user.Username)
            .FirstOrDefault() ?? "";

        var wktWriter = new WKTWriter();

        return new
        {
            stop.Id,
            stop.Name,
            stop.RouteId,

            RouteName = stop.Route?.Name ?? "",
            RouteColor = stop.Route?.Color ?? "#7c3aed",

            stop.OrderNumber,
            stop.UserId,

            Username = stopUsername,

            stop.IsActive,
            stop.IsDeleted,
            stop.CreatedDate,
            stop.ModifiedDate,

            Wkt = wktWriter.Write(stop.Geometry)
        };
    }

    public object CreateStop(
        StopDto dto,
        int userId
    )
    {
        ValidateStopDto(dto);

        var route = _context.Routes
            .FirstOrDefault(route =>
                route.Id == dto.RouteId &&
                route.IsActive &&
                !route.IsDeleted
            );

        if (route == null)
        {
            throw new Exception(
                "Durak eklenmek istenen güzergah bulunamadı."
            );
        }

        /*
         * Şimdilik yalnızca güzergahı oluşturan kullanıcı
         * o güzergaha durak ekleyebilir.
         */
        if (route.UserId != userId)
        {
            throw new Exception(
                "Bu güzergaha durak ekleme yetkiniz yok."
            );
        }

        var stopName = dto.Name.Trim();

        var sameNameExists = _context.Stops
            .Any(stop =>
                stop.RouteId == dto.RouteId &&
                stop.IsActive &&
                !stop.IsDeleted &&
                stop.Name.ToLower() ==
                stopName.ToLower()
            );

        if (sameNameExists)
        {
            throw new Exception(
                "Bu güzergahta aynı isimde aktif bir durak zaten bulunuyor."
            );
        }

        var geometry = ReadPointGeometry(dto.Wkt);

        var lastOrderNumber = _context.Stops
            .Where(stop =>
                stop.RouteId == dto.RouteId &&
                stop.IsActive &&
                !stop.IsDeleted
            )
            .Select(stop => (int?)stop.OrderNumber)
            .Max() ?? 0;

        var stop = new Stop
        {
            Name = stopName,
            RouteId = dto.RouteId,
            OrderNumber = lastOrderNumber + 1,
            Geometry = geometry,
            UserId = userId,
            IsActive = true,
            IsDeleted = false,
            CreatedDate = DateTime.UtcNow
        };

        _context.Stops.Add(stop);
        _context.SaveChanges();

        return new
        {
            message = "Durak başarıyla eklendi.",
            stop.Id,
            stop.Name,
            stop.RouteId,
            stop.OrderNumber,
            stop.UserId,
            stop.CreatedDate,

            Wkt = new WKTWriter()
                .Write(stop.Geometry)
        };
    }

    public bool UpdateStop(
        int id,
        StopDto dto,
        int userId
    )
    {
        ValidateStopDto(dto);

        var stop = _context.Stops
            .Include(stop => stop.Route)
            .FirstOrDefault(stop =>
                stop.Id == id &&
                !stop.IsDeleted
            );

        if (stop == null)
        {
            return false;
        }

        if (stop.UserId != userId)
        {
            throw new Exception(
                "Bu durağı güncelleme yetkiniz yok."
            );
        }

        var targetRoute = _context.Routes
            .FirstOrDefault(route =>
                route.Id == dto.RouteId &&
                route.IsActive &&
                !route.IsDeleted
            );

        if (targetRoute == null)
        {
            throw new Exception(
                "Seçilen güzergah bulunamadı."
            );
        }

        if (targetRoute.UserId != userId)
        {
            throw new Exception(
                "Bu güzergaha durak taşıma yetkiniz yok."
            );
        }

        var stopName = dto.Name.Trim();

        var sameNameExists = _context.Stops
            .Any(currentStop =>
                currentStop.Id != id &&
                currentStop.RouteId == dto.RouteId &&
                currentStop.IsActive &&
                !currentStop.IsDeleted &&
                currentStop.Name.ToLower() ==
                stopName.ToLower()
            );

        if (sameNameExists)
        {
            throw new Exception(
                "Bu güzergahta aynı isimde aktif bir durak zaten bulunuyor."
            );
        }

        var oldRouteId = stop.RouteId;

        stop.Name = stopName;
        stop.Geometry = ReadPointGeometry(dto.Wkt);
        stop.ModifiedUserId = userId;
        stop.ModifiedDate = DateTime.UtcNow;

        /*
         * Durak başka bir güzergaha taşınıyorsa
         * yeni güzergahın en sonuna eklenir.
         */
        if (oldRouteId != dto.RouteId)
        {
            var lastOrderNumber = _context.Stops
                .Where(currentStop =>
                    currentStop.RouteId == dto.RouteId &&
                    currentStop.Id != id &&
                    currentStop.IsActive &&
                    !currentStop.IsDeleted
                )
                .Select(currentStop =>
                    (int?)currentStop.OrderNumber
                )
                .Max() ?? 0;

            stop.RouteId = dto.RouteId;
            stop.OrderNumber = lastOrderNumber + 1;
        }

        _context.SaveChanges();

        /*
         * Durak başka güzergaha taşınmışsa
         * eski güzergahın sıra numaralarını düzeltir.
         */
        if (oldRouteId != dto.RouteId)
        {
            NormalizeOrderNumbers(oldRouteId);
        }

        return true;
    }

    public bool DeleteStop(
        int id,
        int userId
    )
    {
        var stop = _context.Stops
            .FirstOrDefault(stop =>
                stop.Id == id &&
                !stop.IsDeleted
            );

        if (stop == null)
        {
            return false;
        }

        if (stop.UserId != userId)
        {
            throw new Exception(
                "Bu durağı silme yetkiniz yok."
            );
        }

        var routeId = stop.RouteId;

        stop.IsDeleted = true;
        stop.IsActive = false;
        stop.ModifiedUserId = userId;
        stop.ModifiedDate = DateTime.UtcNow;

        _context.SaveChanges();

        NormalizeOrderNumbers(routeId);

        return true;
    }

    public bool ReorderStops(
        StopReorderDto dto,
        int userId
    )
    {
        if (dto == null)
        {
            throw new Exception(
                "Sıralama bilgileri gönderilmedi."
            );
        }

        if (dto.RouteId <= 0)
        {
            throw new Exception(
                "Geçerli bir güzergah seçilmelidir."
            );
        }

        if (dto.StopIds == null ||
            dto.StopIds.Count == 0)
        {
            throw new Exception(
                "Sıralanacak durak bulunamadı."
            );
        }

        if (dto.StopIds.Count !=
            dto.StopIds.Distinct().Count())
        {
            throw new Exception(
                "Durak listesinde tekrarlanan kayıtlar bulunuyor."
            );
        }

        var route = _context.Routes
            .FirstOrDefault(route =>
                route.Id == dto.RouteId &&
                route.IsActive &&
                !route.IsDeleted
            );

        if (route == null)
        {
            return false;
        }

        if (route.UserId != userId)
        {
            throw new Exception(
                "Bu güzergahın duraklarını sıralama yetkiniz yok."
            );
        }

        var activeStops = _context.Stops
            .Where(stop =>
                stop.RouteId == dto.RouteId &&
                stop.IsActive &&
                !stop.IsDeleted
            )
            .ToList();

        var activeStopIds = activeStops
            .Select(stop => stop.Id)
            .OrderBy(id => id)
            .ToList();

        var requestedStopIds = dto.StopIds
            .OrderBy(id => id)
            .ToList();

        if (!activeStopIds.SequenceEqual(
                requestedStopIds))
        {
            throw new Exception(
                "Gönderilen durak listesi güzergahın aktif duraklarıyla eşleşmiyor."
            );
        }

        for (var index = 0;
             index < dto.StopIds.Count;
             index++)
        {
            var stopId = dto.StopIds[index];

            var stop = activeStops
                .First(stop => stop.Id == stopId);

            stop.OrderNumber = index + 1;
            stop.ModifiedUserId = userId;
            stop.ModifiedDate = DateTime.UtcNow;
        }

        _context.SaveChanges();

        return true;
    }

    private static void ValidateStopDto(
        StopDto dto
    )
    {
        if (dto == null)
        {
            throw new Exception(
                "Durak bilgileri gönderilmedi."
            );
        }

        if (string.IsNullOrWhiteSpace(dto.Name))
        {
            throw new Exception(
                "Durak adı zorunludur."
            );
        }

        if (dto.Name.Trim().Length > 150)
        {
            throw new Exception(
                "Durak adı en fazla 150 karakter olabilir."
            );
        }

        if (dto.RouteId <= 0)
        {
            throw new Exception(
                "Güzergah seçimi zorunludur."
            );
        }

        if (string.IsNullOrWhiteSpace(dto.Wkt))
        {
            throw new Exception(
                "Durak konumu zorunludur."
            );
        }
    }

    private static Point ReadPointGeometry(
        string wkt
    )
    {
        try
        {
            var geometryFactory =
                NetTopologySuite.NtsGeometryServices
                    .Instance
                    .CreateGeometryFactory(
                        srid: 4326
                    );

            var wktReader =
                new WKTReader(geometryFactory);

            var geometry =
                wktReader.Read(wkt.Trim());

            if (geometry is not Point point)
            {
                throw new Exception(
                    "Durak konumu Point geometrisi olmalıdır."
                );
            }

            if (point.IsEmpty)
            {
                throw new Exception(
                    "Durak konumu boş olamaz."
                );
            }

            if (double.IsNaN(point.X) ||
                double.IsNaN(point.Y) ||
                double.IsInfinity(point.X) ||
                double.IsInfinity(point.Y))
            {
                throw new Exception(
                    "Durak koordinatları geçersiz."
                );
            }

            if (point.X < -180 ||
                point.X > 180 ||
                point.Y < -90 ||
                point.Y > 90)
            {
                throw new Exception(
                    "Durak koordinatları geçerli dünya koordinatlarının dışında."
                );
            }

            point.SRID = 4326;

            return point;
        }
        catch (Exception ex)
        {
            if (ex.Message.Contains(
                    "Durak",
                    StringComparison.OrdinalIgnoreCase))
            {
                throw;
            }

            throw new Exception(
                "Durak konumu geçerli bir WKT Point formatında olmalıdır. Örnek: POINT (29.0 41.0)"
            );
        }
    }

    private void NormalizeOrderNumbers(
        int routeId
    )
    {
        var stops = _context.Stops
            .Where(stop =>
                stop.RouteId == routeId &&
                stop.IsActive &&
                !stop.IsDeleted
            )
            .OrderBy(stop => stop.OrderNumber)
            .ThenBy(stop => stop.Id)
            .ToList();

        for (var index = 0;
             index < stops.Count;
             index++)
        {
            stops[index].OrderNumber =
                index + 1;
        }

        _context.SaveChanges();
    }
}