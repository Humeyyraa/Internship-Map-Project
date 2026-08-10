namespace MapApi.DTOs;

public class PoiDto
{
    public string Name { get; set; } = "";

    public int CategoryId { get; set; }

    public string WorkingHours { get; set; } = "";

    public string Wkt { get; set; } = "";
}