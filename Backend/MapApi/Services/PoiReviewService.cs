using MapApi.Data;
using MapApi.DTOs;
using MapApi.Models;
using Microsoft.EntityFrameworkCore;

namespace MapApi.Services
{
    public class PoiReviewService : IPoiReviewService
    {
        private readonly AppDbContext _context;

        public PoiReviewService(AppDbContext context)
        {
            _context = context;
        }

        public void SaveReview(PoiReviewDto dto, int userId)
        {
            if (dto.PoiId <= 0)
            {
                throw new Exception("Geçerli bir POI seçilmelidir.");
            }

            if (dto.Score < 1 || dto.Score > 5)
            {
                throw new Exception("Puan 1 ile 5 arasında olmalıdır.");
            }

            var poiExists = _context.Pois
                .AsNoTracking()
                .Any(x =>
                    x.Id == dto.PoiId &&
                    x.IsActive &&
                    !x.IsDeleted);

            if (!poiExists)
            {
                throw new Exception(
                    "POI bulunamadı veya aktif değil.");
            }

            var existingReview = _context.PoiReviews
                .FirstOrDefault(x =>
                    x.PoiId == dto.PoiId &&
                    x.UserId == userId);

            if (existingReview == null)
            {
                var review = new PoiReview
                {
                    PoiId = dto.PoiId,
                    UserId = userId,
                    Score = dto.Score,
                    Comment = dto.Comment?.Trim() ?? "",
                    IsActive = true,
                    IsDeleted = false,
                    CreatedDate = DateTime.UtcNow
                };

                _context.PoiReviews.Add(review);
            }
            else
            {
                existingReview.Score = dto.Score;
                existingReview.Comment = dto.Comment?.Trim() ?? "";
                existingReview.IsActive = true;
                existingReview.IsDeleted = false;
                existingReview.ModifiedDate = DateTime.UtcNow;
            }

            _context.SaveChanges();
        }

        public List<PoiReviewResponseDto> GetReviews(int poiId)
        {
            var poiExists = _context.Pois
                .AsNoTracking()
                .Any(x =>
                    x.Id == poiId &&
                    x.IsActive &&
                    !x.IsDeleted);

            if (!poiExists)
            {
                throw new Exception(
                    "POI bulunamadı veya aktif değil.");
            }

            return _context.PoiReviews
                .AsNoTracking()
                .Include(x => x.User)
                .Where(x =>
                    x.PoiId == poiId &&
                    x.IsActive &&
                    !x.IsDeleted)
                .OrderByDescending(x =>
                    x.ModifiedDate ?? x.CreatedDate)
                .Select(x => new PoiReviewResponseDto
                {
                    Id = x.Id,
                    UserId = x.UserId,
                    Username = x.User != null
                        ? x.User.Username
                        : "",
                    Score = x.Score,
                    Comment = x.Comment,
                    CreatedDate =
                        x.ModifiedDate ?? x.CreatedDate
                })
                .ToList();
        }

        public double GetAverageScore(int poiId)
        {
            var scores = _context.PoiReviews
                .AsNoTracking()
                .Where(x =>
                    x.PoiId == poiId &&
                    x.IsActive &&
                    !x.IsDeleted)
                .Select(x => x.Score);

            if (!scores.Any())
            {
                return 0;
            }

            return Math.Round(scores.Average(), 1);
        }

        public int GetReviewCount(int poiId)
        {
            return _context.PoiReviews
                .AsNoTracking()
                .Count(x =>
                    x.PoiId == poiId &&
                    x.IsActive &&
                    !x.IsDeleted);
        }
    }
}