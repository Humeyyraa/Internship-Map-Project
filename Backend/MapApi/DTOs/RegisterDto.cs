namespace MapApi.DTOs
{
    public class RegisterDto
    {
        public string Username { get; set; } = string.Empty;

        public string Password { get; set; } = string.Empty;

        public string? Gender { get; set; }

        public string? Department { get; set; }

        public string? Position { get; set; }
    }
}