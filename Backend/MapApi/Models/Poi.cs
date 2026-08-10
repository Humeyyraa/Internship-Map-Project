using NetTopologySuite.Geometries;

namespace MapApi.Models
{
    public class Poi
    {
        public int Id { get; set; }

        public string Name { get; set; } = "";

        public int CategoryId { get; set; }

        public PoiCategory? Category { get; set; }

        public string WorkingHours { get; set; } = "";

        public Point Geometry { get; set; } = null!;

        public int UserId { get; set; }

        public User? User { get; set; }

        public bool IsActive { get; set; } = true;

        public bool IsDeleted { get; set; } = false;

        public DateTime CreatedDate { get; set; } = DateTime.UtcNow;

        public DateTime? ModifiedDate { get; set; }

        public int? ModifiedUserId { get; set; }
        public ICollection<PoiPhoto> Photos { get; set; } = new List<PoiPhoto>();
    }
}