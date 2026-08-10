namespace MapApi.Models
{
    public class GeometryQueryDto
    {
        public int Id { get; set; }

        public string Type { get; set; } = "";

        public string Name { get; set; } = "";

        public string Color { get; set; } = "";

        public string? Note { get; set; }

        public DateTime CreatedDate { get; set; }

        public DateTime? ModifiedDate { get; set; }
    }
}