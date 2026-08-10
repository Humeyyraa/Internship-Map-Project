namespace MapApi.DTOs
{
    public class PoiReviewDto
    {
        public int PoiId { get; set; }

        // 1-5 yıldız
        public int Score { get; set; }

        public string Comment { get; set; } = "";
    }
}