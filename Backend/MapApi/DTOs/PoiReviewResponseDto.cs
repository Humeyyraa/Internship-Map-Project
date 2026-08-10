namespace MapApi.DTOs
{
    public class PoiReviewResponseDto
    {
        public int Id { get; set; }

        public int UserId { get; set; }

        public string Username { get; set; } = "";

        public int Score { get; set; }

        public string Comment { get; set; } = "";

        public DateTime CreatedDate { get; set; }
    }
}