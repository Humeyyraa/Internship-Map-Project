using Microsoft.EntityFrameworkCore;
using MapApi.Data;
using MapApi.Models;

namespace MapApi.Services
{
    public class GeometryService : IGeometryService
    {
        private readonly AppDbContext _context;

        public GeometryService(AppDbContext context)
        {
            _context = context;
        }

       private bool IsInsideUserGeoAuthority(string wkt, int userId)
{
    var result = _context.Database
        .SqlQueryRaw<int>(
            @"
            SELECT
            CASE WHEN EXISTS (
                SELECT 1
                FROM ""GeoAuthorities"" ga
                WHERE ga.""IsActive"" = TRUE
                  AND ga.""IsDeleted"" = FALSE
                  AND (
                        ga.""UserId"" = {0}
                        OR ga.""RoleId"" IN (
                            SELECT ur.""RoleId""
                            FROM ""UserRoles"" ur
                            WHERE ur.""UserId"" = {0}
                              AND ur.""IsActive"" = TRUE
                              AND ur.""IsDeleted"" = FALSE
                        )
                  )
                  AND ST_Covers(
                        ST_GeomFromText(ga.""Wkt"",4326),
                        ST_GeomFromText({1},4326)
                  )
            )
            THEN 1 ELSE 0 END AS ""Value""
            ",
            userId,
            wkt
        )
        .FirstOrDefault();

    return result == 1;
}

public PointEntity SavePoint(PointEntity point, int userId)
{
    if (!IsInsideUserGeoAuthority(point.Wkt, userId))
        throw new Exception("Bu alan dışında çizim yapma yetkiniz yok.");

    point.UserId = userId;

    _context.Points.Add(point);
    _context.SaveChanges();

    return point;
}

public LineEntity SaveLine(LineEntity line, int userId)
{
    if (!IsInsideUserGeoAuthority(line.Wkt, userId))
        throw new Exception("Bu alan dışında çizim yapma yetkiniz yok.");

    line.UserId = userId;

    _context.Lines.Add(line);
    _context.SaveChanges();

    return line;
}

public PolygonEntity SavePolygon(PolygonEntity polygon, int userId)
{
    if (!IsInsideUserGeoAuthority(polygon.Wkt, userId))
        throw new Exception("Bu alan dışında çizim yapma yetkiniz yok.");

    polygon.UserId = userId;

    _context.Polygons.Add(polygon);
    _context.SaveChanges();

    return polygon;
}
        public object GetAllGeometries(int userId)
        {
            return new
            {
                points = _context.Points.Where(x => x.UserId == userId).ToList(),
                lines = _context.Lines.Where(x => x.UserId == userId).ToList(),
                polygons = _context.Polygons.Where(x => x.UserId == userId).ToList()
            };
        }

        public bool DeletePoint(int id, int userId)
        {
            var point = _context.Points.FirstOrDefault(x => x.Id == id && x.UserId == userId);

            if (point == null)
                return false;

            _context.Points.Remove(point);
            _context.SaveChanges();

            return true;
        }

        public bool DeleteLine(int id, int userId)
        {
            var line = _context.Lines.FirstOrDefault(x => x.Id == id && x.UserId == userId);

            if (line == null)
                return false;

            _context.Lines.Remove(line);
            _context.SaveChanges();

            return true;
        }

        public bool DeletePolygon(int id, int userId)
        {
            var polygon = _context.Polygons.FirstOrDefault(x => x.Id == id && x.UserId == userId);

            if (polygon == null)
                return false;

            _context.Polygons.Remove(polygon);
            _context.SaveChanges();

            return true;
        }

        public bool UpdatePointLocation(int id, string wkt, int userId)
        {
            var point = _context.Points.FirstOrDefault(x => x.Id == id && x.UserId == userId);

            if (point == null)
                return false;

            point.Wkt = wkt;
            point.ModifiedUserId = userId;
            point.ModifiedDate = DateTime.UtcNow;

            _context.SaveChanges();

            return true;
        }

        public bool UpdateLineLocation(int id, string wkt, int userId)
        {
            var line = _context.Lines.FirstOrDefault(x => x.Id == id && x.UserId == userId);

            if (line == null)
                return false;

            line.Wkt = wkt;
            line.ModifiedUserId = userId;
            line.ModifiedDate = DateTime.UtcNow;

            _context.SaveChanges();

            return true;
        }

        public bool UpdatePolygonLocation(int id, string wkt, int userId)
        {
            var polygon = _context.Polygons.FirstOrDefault(x => x.Id == id && x.UserId == userId);

            if (polygon == null)
                return false;

            polygon.Wkt = wkt;
            polygon.ModifiedUserId = userId;
            polygon.ModifiedDate = DateTime.UtcNow;

            _context.SaveChanges();

            return true;
        }

        public bool UpdatePointInfo(int id, PointEntity pointData, int userId)
        {
            var point = _context.Points.FirstOrDefault(x => x.Id == id && x.UserId == userId);

            if (point == null)
                return false;

            point.Name = pointData.Name;
            point.Color = pointData.Color;
            point.Note = pointData.Note;
            point.ModifiedUserId = userId;
            point.ModifiedDate = DateTime.UtcNow;

            _context.SaveChanges();

            return true;
        }

        public bool UpdateLineInfo(int id, LineEntity lineData, int userId)
        {
            var line = _context.Lines.FirstOrDefault(x => x.Id == id && x.UserId == userId);

            if (line == null)
                return false;

            line.Name = lineData.Name;
            line.Color = lineData.Color;
            line.Note = lineData.Note;
            line.ModifiedUserId = userId;
            line.ModifiedDate = DateTime.UtcNow;

            _context.SaveChanges();

            return true;
        }

        public bool UpdatePolygonInfo(int id, PolygonEntity polygonData, int userId)
        {
            var polygon = _context.Polygons.FirstOrDefault(x => x.Id == id && x.UserId == userId);

            if (polygon == null)
                return false;

            polygon.Name = polygonData.Name;
            polygon.Color = polygonData.Color;
            polygon.Note = polygonData.Note;
            polygon.ModifiedUserId = userId;
            polygon.ModifiedDate = DateTime.UtcNow;

            _context.SaveChanges();

            return true;
        }
        public object QueryGeometries(
    int userId,
    string? name,
    string? type,
    DateTime? startDate,
    DateTime? endDate,
    string? sortBy,
    string? sortDir)
{
    var points = _context.Points
        .Where(x => x.UserId == userId)
        .Select(x => new GeometryQueryDto
        {
            Id = x.Id,
            Type = "Point",
            Name = x.Name,
            Color = x.Color,
            Note = x.Note,
            CreatedDate = x.CreatedDate,
            ModifiedDate = x.ModifiedDate
        });

    var lines = _context.Lines
        .Where(x => x.UserId == userId)
        .Select(x => new GeometryQueryDto
        {
            Id = x.Id,
            Type = "LineString",
            Name = x.Name,
            Color = x.Color,
            Note = x.Note,
            CreatedDate = x.CreatedDate,
            ModifiedDate = x.ModifiedDate
        });

    var polygons = _context.Polygons
        .Where(x => x.UserId == userId)
        .Select(x => new GeometryQueryDto
        {
            Id = x.Id,
            Type = "Polygon",
            Name = x.Name,
            Color = x.Color,
            Note = x.Note,
            CreatedDate = x.CreatedDate,
            ModifiedDate = x.ModifiedDate
        });

    var query = points.Concat(lines).Concat(polygons);

    if (!string.IsNullOrWhiteSpace(name))
    {
        query = query.Where(x => x.Name.ToLower().Contains(name.ToLower()));
    }

    if (!string.IsNullOrWhiteSpace(type))
    {
        query = query.Where(x => x.Type == type);
    }

    if (startDate.HasValue)
    {
        query = query.Where(x => x.CreatedDate >= startDate.Value);
    }

    if (endDate.HasValue)
    {
        query = query.Where(x => x.CreatedDate <= endDate.Value);
    }

    bool desc = sortDir?.ToLower() == "desc";

    query = sortBy?.ToLower() switch
    {
        "name" => desc
            ? query.OrderByDescending(x => x.Name)
            : query.OrderBy(x => x.Name),

        "modifieddate" => desc
            ? query.OrderByDescending(x => x.ModifiedDate)
            : query.OrderBy(x => x.ModifiedDate),

        _ => desc
            ? query.OrderByDescending(x => x.CreatedDate)
            : query.OrderBy(x => x.CreatedDate)
    };

    return query.ToList();
}
    }
}