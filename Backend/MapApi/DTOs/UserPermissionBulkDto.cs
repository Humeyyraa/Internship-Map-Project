namespace MapApi.DTOs
{
    public class UserPermissionBulkDto
    {
        public int UserId { get; set; }

        public List<int> PermissionIds { get; set; } = new();
    }
}