using MapApi.Data;
using MapApi.DTOs;
using Microsoft.EntityFrameworkCore;
using NetTopologySuite.IO;
using TransportRoute = MapApi.Models.Route;

namespace MapApi.Services
{
    public class RouteService : IRouteService
    {
        private readonly AppDbContext _context;
        private readonly IOsrmService _osrmService;

        public RouteService(
            AppDbContext context,
            IOsrmService osrmService)
        {
            _context = context;
            _osrmService = osrmService;
        }

        public object GetAllRoutes()
        {
            var routes = _context.Routes
                .AsNoTracking()
                .Where(route =>
                    route.IsActive &&
                    !route.IsDeleted)
                .OrderBy(route => route.Name)
                .Select(route => new
{
    route.Id,
    route.Name,
    route.Color,
    route.DailyTripCount,
    route.UserId,

                    Username = route.User != null
                        ? route.User.Username
                        : "",

                    route.RouteWkt,
                    route.DistanceMeters,
                    route.DurationSeconds,
                    route.RouteUpdatedDate,

                    route.IsActive,
                    route.IsDeleted,
                    route.CreatedDate,
                    route.ModifiedDate,

                    StopCount = route.Stops.Count(stop =>
                        stop.IsActive &&
                        !stop.IsDeleted)
                })
                .ToList();

            return routes;
        }

        public object? GetRouteById(int id)
        {
            var route = _context.Routes
                .AsNoTracking()
                .Include(route => route.User)
                .Include(route => route.Stops)
                    .ThenInclude(stop => stop.User)
                .FirstOrDefault(route =>
                    route.Id == id &&
                    route.IsActive &&
                    !route.IsDeleted);

            if (route == null)
            {
                return null;
            }

            var wktWriter = new WKTWriter();

            var stops = route.Stops
                .Where(stop =>
                    stop.IsActive &&
                    !stop.IsDeleted)
                .OrderBy(stop => stop.OrderNumber)
                .Select(stop => new
                {
                    stop.Id,
                    stop.Name,
                    stop.RouteId,
                    stop.OrderNumber,
                    stop.UserId,

                    Username = stop.User?.Username ?? "",

                    stop.IsActive,
                    stop.IsDeleted,
                    stop.CreatedDate,
                    stop.ModifiedDate,

                    Wkt = wktWriter.Write(stop.Geometry)
                })
                .ToList();

           return new
{
    route.Id,
    route.Name,
    route.Color,
    route.DailyTripCount,
    route.UserId,

    Username = route.User?.Username ?? "",

    route.RouteWkt,
    route.DistanceMeters,
    route.DurationSeconds,
    route.RouteUpdatedDate,

    route.IsActive,
    route.IsDeleted,
    route.CreatedDate,
    route.ModifiedDate,

    StopCount = stops.Count,

    Stops = stops
};
        }

        public object CreateRoute(
            RouteDto dto,
            int userId)
        {
            ValidateRouteDto(dto);

            var routeName = dto.Name.Trim();

            var sameNameExists = _context.Routes
                .Any(route =>
                    route.IsActive &&
                    !route.IsDeleted &&
                    route.Name.ToLower() ==
                    routeName.ToLower());

            if (sameNameExists)
            {
                throw new Exception(
                    "Bu isimde aktif bir güzergah zaten bulunuyor.");
            }

            var route = new TransportRoute
{
    Name = routeName,
    Color = NormalizeColor(dto.Color),
    DailyTripCount = dto.DailyTripCount,
    UserId = userId,
    IsActive = true,
    IsDeleted = false,
    CreatedDate = DateTime.UtcNow
};

            _context.Routes.Add(route);
            _context.SaveChanges();

            return new
{
    message = "Güzergah başarıyla eklendi.",
    route.Id,
    route.Name,
    route.Color,
    route.DailyTripCount,
    route.UserId,
    route.CreatedDate
};
        }

        public bool UpdateRoute(
            int id,
            RouteDto dto,
            int userId)
        {
            var route = _context.Routes
                .FirstOrDefault(route =>
                    route.Id == id &&
                    !route.IsDeleted);

            if (route == null)
            {
                return false;
            }

            /*
             * Şimdilik güzergahı oluşturan kullanıcı
             * güzergahı düzenleyebilir.
             *
             * Rol ve Permission kontrollerini ilerleyen
             * yetkilendirme aşamasında ayrıca bağlayacağız.
             */
            if (route.UserId != userId)
            {
                throw new Exception(
                    "Bu güzergahı güncelleme yetkiniz yok.");
            }

            ValidateRouteDto(dto);

            var routeName = dto.Name.Trim();

            var sameNameExists = _context.Routes
                .Any(currentRoute =>
                    currentRoute.Id != id &&
                    currentRoute.IsActive &&
                    !currentRoute.IsDeleted &&
                    currentRoute.Name.ToLower() ==
                    routeName.ToLower());

            if (sameNameExists)
            {
                throw new Exception(
                    "Bu isimde aktif bir güzergah zaten bulunuyor.");
            }

            route.Name = routeName;
route.Color = NormalizeColor(dto.Color);
route.DailyTripCount = dto.DailyTripCount;
route.ModifiedUserId = userId;
route.ModifiedDate = DateTime.UtcNow;
            _context.SaveChanges();

            return true;
        }

        public bool DeleteRoute(
            int id,
            int userId)
        {
            var route = _context.Routes
                .Include(route => route.Stops)
                .FirstOrDefault(route =>
                    route.Id == id &&
                    !route.IsDeleted);

            if (route == null)
            {
                return false;
            }

            if (route.UserId != userId)
            {
                throw new Exception(
                    "Bu güzergahı silme yetkiniz yok.");
            }

            var hasActiveStops = route.Stops.Any(stop =>
                stop.IsActive &&
                !stop.IsDeleted);

            if (hasActiveStops)
            {
                throw new Exception(
                    "Bu güzergaha bağlı aktif duraklar bulunduğu için güzergah silinemez. Önce durakları silmelisiniz.");
            }

            route.IsDeleted = true;
            route.IsActive = false;
            route.ModifiedUserId = userId;
            route.ModifiedDate = DateTime.UtcNow;

            _context.SaveChanges();

            return true;
        }

        public async Task<object> GenerateRouteAsync(
            int routeId,
            int userId)
        {
            var route = await _context.Routes
                .Include(route => route.Stops)
                .FirstOrDefaultAsync(route =>
                    route.Id == routeId &&
                    route.IsActive &&
                    !route.IsDeleted);

            if (route == null)
            {
                throw new Exception(
                    "Güzergah bulunamadı.");
            }

            if (route.UserId != userId)
            {
                throw new Exception(
                    "Bu güzergah için rota oluşturma yetkiniz yok.");
            }

            var stopGeometries = route.Stops
                .Where(stop =>
                    stop.IsActive &&
                    !stop.IsDeleted)
                .OrderBy(stop => stop.OrderNumber)
                .Select(stop => stop.Geometry)
                .ToList();

            if (stopGeometries.Count < 2)
            {
                throw new Exception(
                    "Rota oluşturmak için güzergaha en az iki durak eklenmelidir.");
            }

            var osrmResult =
                await _osrmService.CreateRouteAsync(
                    stopGeometries);

            var wktWriter = new WKTWriter();

            route.RouteWkt =
                wktWriter.Write(osrmResult.Geometry);

            route.DistanceMeters =
                osrmResult.DistanceMeters;

            route.DurationSeconds =
                osrmResult.DurationSeconds;

            route.RouteUpdatedDate =
                DateTime.UtcNow;

            route.ModifiedDate =
                DateTime.UtcNow;

            route.ModifiedUserId =
                userId;

            await _context.SaveChangesAsync();

            return new
            {
                message = "Rota başarıyla oluşturuldu.",

                route.Id,
                route.Name,
                route.Color,

                route.RouteWkt,
                route.DistanceMeters,
                route.DurationSeconds,
                route.RouteUpdatedDate
            };
        }

        private static void ValidateRouteDto(
            RouteDto dto)
        {
            if (dto == null)
            {
                throw new Exception(
                    "Güzergah bilgileri gönderilmedi.");
            }

            if (string.IsNullOrWhiteSpace(dto.Name))
            {
                throw new Exception(
                    "Güzergah adı zorunludur.");
            }

            if (dto.Name.Trim().Length > 150)
            {
                throw new Exception(
                    "Güzergah adı en fazla 150 karakter olabilir.");
            }

            if (string.IsNullOrWhiteSpace(dto.Color))
            {
                throw new Exception(
                    "Güzergah rengi zorunludur.");
            }

            var color = dto.Color.Trim();

            var isValidColor =
                color.StartsWith("#") &&
                (color.Length == 4 ||
                 color.Length == 7);

            if (!isValidColor)
            {
                throw new Exception(
                    "Güzergah rengi geçerli bir HEX renk kodu olmalıdır. Örnek: #7c3aed");
            }

            var hexPart = color[1..];

            var containsInvalidCharacter =
                hexPart.Any(character =>
                    !Uri.IsHexDigit(character));

            if (containsInvalidCharacter)
            {
                throw new Exception(
                    "Güzergah rengi geçerli bir HEX renk kodu olmalıdır.");
            }
        }

        private static string NormalizeColor(
            string color)
        {
            return color
                .Trim()
                .ToLowerInvariant();
        }
    }
}