using NetTopologySuite.Geometries;

namespace MapApi.Models
{
    public class Stop
    {
        public int Id { get; set; }

        public string Name { get; set; } = "";

        public int RouteId { get; set; }

        public Route? Route { get; set; }

        public int OrderNumber { get; set; }

        public Point Geometry { get; set; } = null!;

        public int UserId { get; set; }

        public User? User { get; set; }

        public bool IsActive { get; set; } = true;

        public bool IsDeleted { get; set; } = false;

        public DateTime CreatedDate { get; set; } = DateTime.UtcNow;

        public DateTime? ModifiedDate { get; set; }

        public int? ModifiedUserId { get; set; }
    }
}