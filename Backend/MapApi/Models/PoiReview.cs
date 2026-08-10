namespace MapApi.Models
{
    public class PoiReview
    {
        public int Id { get; set; }

        public int PoiId { get; set; }

        public Poi? Poi { get; set; }

        public int UserId { get; set; }

        public User? User { get; set; }

        public int Score { get; set; }

        public string Comment { get; set; } = "";

        public bool IsActive { get; set; } = true;

        public bool IsDeleted { get; set; } = false;

        public DateTime CreatedDate { get; set; } = DateTime.UtcNow;

        public DateTime? ModifiedDate { get; set; }
    }
}