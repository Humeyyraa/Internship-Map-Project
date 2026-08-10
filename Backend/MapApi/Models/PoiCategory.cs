namespace MapApi.Models
{
    public class PoiCategory
    {
        public int Id { get; set; }

        public string Name { get; set; } = "";

        public string Description { get; set; } = "";

        // Null ise ana kategori,
        // doluysa başka bir kategorinin alt kategorisidir.
        public int? ParentCategoryId { get; set; }

        public PoiCategory? ParentCategory { get; set; }

        public ICollection<PoiCategory> SubCategories { get; set; }
            = new List<PoiCategory>();

        public bool IsActive { get; set; } = true;

        public bool IsDeleted { get; set; } = false;

        public DateTime CreatedDate { get; set; } = DateTime.UtcNow;

        public int? CreatedUserId { get; set; }

        public DateTime? ModifiedDate { get; set; }

        public int? ModifiedUserId { get; set; }
    }
}