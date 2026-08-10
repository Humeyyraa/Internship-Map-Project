namespace MapApi.DTOs
{
    public class StopReorderDto
    {
        public int RouteId { get; set; }

        public List<int> StopIds { get; set; } = new List<int>();
    }
}