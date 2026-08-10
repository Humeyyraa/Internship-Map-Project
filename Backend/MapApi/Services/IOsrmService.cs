using NetTopologySuite.Geometries;

namespace MapApi.Services;

public interface IOsrmService
{
    Task<OsrmRouteResult> CreateRouteAsync(
        IReadOnlyList<Point> stops
    );

    Task<List<OsrmRouteResult>> CreateAlternativeRoutesAsync(
        IReadOnlyList<Point> stops
    );
}

public class OsrmRouteResult
{
    public LineString Geometry { get; set; } = null!;

    public double DistanceMeters { get; set; }

    public double DurationSeconds { get; set; }
}