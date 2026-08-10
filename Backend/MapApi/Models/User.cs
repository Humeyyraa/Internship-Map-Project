namespace MapApi.Models
{
    public class User
    {
        public int Id { get; set; }

        public string Username { get; set; } = string.Empty;

        public string Password { get; set; } = string.Empty;

        public string? Gender { get; set; }

        public string? Department { get; set; }

        public string? Position { get; set; }

        public bool IsDeleted { get; set; } = false;

        public bool IsActive { get; set; } = true;

        public DateTime? ModifiedDate { get; set; }
        public ICollection<PoiPhoto> Photos { get; set; } = new List<PoiPhoto>();
    }
}