using System;

namespace MapApi.Models
{
    public class GeoAuthority
    {
        public int Id { get; set; }

        public string Name { get; set; } = string.Empty;

        public int? UserId { get; set; }
        public int? RoleId { get; set; }

        public string Wkt { get; set; } = string.Empty;

        public bool IsDeleted { get; set; } = false;
        public bool IsActive { get; set; } = true;

        public DateTime CreatedDate { get; set; } = DateTime.UtcNow;
        public DateTime? ModifiedDate { get; set; }
    }
}