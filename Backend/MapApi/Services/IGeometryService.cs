using MapApi.Models;

namespace MapApi.Services
{
    public interface IGeometryService
    {
        PointEntity SavePoint(PointEntity point, int userId);

        LineEntity SaveLine(LineEntity line, int userId);

        PolygonEntity SavePolygon(PolygonEntity polygon, int userId);

        object GetAllGeometries(int userId);

        bool DeletePoint(int id, int userId);

        bool DeleteLine(int id, int userId);

        bool DeletePolygon(int id, int userId);

        bool UpdatePointLocation(int id, string wkt, int userId);

        bool UpdateLineLocation(int id, string wkt, int userId);

        bool UpdatePolygonLocation(int id, string wkt, int userId);
        bool UpdatePointInfo(int id, PointEntity point, int userId);

bool UpdateLineInfo(int id, LineEntity line, int userId);

bool UpdatePolygonInfo(int id, PolygonEntity polygon, int userId);
object QueryGeometries(
    int userId,
    string? name,
    string? type,
    DateTime? startDate,
    DateTime? endDate,
    string? sortBy,
    string? sortDir
);

}
}