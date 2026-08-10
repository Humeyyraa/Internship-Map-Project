namespace MapApi.DTOs
{
    public class StopDto
    {
        public string Name { get; set; } = "";

        public int RouteId { get; set; }

        public string Wkt { get; set; } = "";
    }
}