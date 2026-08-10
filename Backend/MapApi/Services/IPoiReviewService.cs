using MapApi.DTOs;

namespace MapApi.Services
{
    public interface IPoiReviewService
    {
        // Kullanıcı puan verir veya günceller
        void SaveReview(PoiReviewDto dto, int userId);

        // Bir POI'nin tüm yorumları
        List<PoiReviewResponseDto> GetReviews(int poiId);

        // Ortalama puan
        double GetAverageScore(int poiId);

        // Toplam değerlendirme sayısı
        int GetReviewCount(int poiId);
    }
}