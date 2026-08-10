namespace MapApi.Models
{
    public class UserPermission
    {
        public int Id { get; set; }

        public int UserId { get; set; }

        public int PermissionId { get; set; }

        public bool IsDeleted { get; set; } = false;

        public bool IsActive { get; set; } = true;

        public DateTime? ModifiedDate { get; set; }
    }
}