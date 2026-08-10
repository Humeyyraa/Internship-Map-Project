namespace MapApi.DTOs;

public class TransitRouteSegmentDto
{
    /*
     * WALKING
     * BUS
     * TRANSFER
     */
    public string Type { get; set; } = "";

    public int OrderNumber { get; set; }

    public string Instruction { get; set; } = "";

    public string FromName { get; set; } = "";

    public string ToName { get; set; } = "";

    public double DistanceMeters { get; set; }

    public double DurationSeconds { get; set; }

    public int? RouteId { get; set; }

    public string? RouteName { get; set; }

    public string? RouteColor { get; set; }

    public int? FromStopId { get; set; }

    public int? ToStopId { get; set; }

    /*
     * GeoJSON LineString koordinatları:
     *
     * [
     *   [longitude, latitude],
     *   [longitude, latitude]
     * ]
     */
    public List<double[]> Coordinates { get; set; } = new();
}