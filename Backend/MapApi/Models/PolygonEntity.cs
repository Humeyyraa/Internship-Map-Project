namespace MapApi.Models
{
    public class PolygonEntity
    {
        public int Id { get; set; }

        public string Wkt { get; set; } = string.Empty;

        public string Name { get; set; } = string.Empty;

        public string Color { get; set; } = "#2563eb";

        public string? Note { get; set; }

        public string? CoordinateInfo { get; set; }

        public DateTime CreatedDate { get; set; } = DateTime.UtcNow;

        public int UserId { get; set; }

        public int? ModifiedUserId { get; set; }

        public DateTime? ModifiedDate { get; set; }
    }
}