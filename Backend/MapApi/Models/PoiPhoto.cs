namespace MapApi.Models
{
    public class PoiPhoto
    {
        public int Id { get; set; }

        public int PoiId { get; set; }

        public Poi? Poi { get; set; }

        public int UserId { get; set; }

        public User? User { get; set; }

        public string FileName { get; set; } = "";

        public string FilePath { get; set; } = "";

        public string ContentType { get; set; } = "";

        public long FileSize { get; set; }

        public bool IsActive { get; set; } = true;

        public bool IsDeleted { get; set; } = false;

        public DateTime CreatedDate { get; set; } = DateTime.UtcNow;

        public DateTime? ModifiedDate { get; set; }

        public int? ModifiedUserId { get; set; }
    }
}