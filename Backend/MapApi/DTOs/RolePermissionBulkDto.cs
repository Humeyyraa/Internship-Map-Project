namespace MapApi.DTOs
{
    public class RolePermissionBulkDto
    {
        public int RoleId { get; set; }

        public List<int> PermissionIds { get; set; } = new();
    }
}