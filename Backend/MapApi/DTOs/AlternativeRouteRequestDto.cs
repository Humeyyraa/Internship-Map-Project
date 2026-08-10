namespace MapApi.DTOs;

public class AlternativeRouteRequestDto
{
    public List<RouteCoordinateDto> Coordinates { get; set; } = new();
}

public class RouteCoordinateDto
{
    public double Longitude { get; set; }

    public double Latitude { get; set; }
}