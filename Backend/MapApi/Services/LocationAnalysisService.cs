using MapApi.Data;
using MapApi.DTOs;
using Microsoft.EntityFrameworkCore;
using NetTopologySuite.Geometries;
using NetTopologySuite.IO;

namespace MapApi.Services
{
    public class LocationAnalysisService : ILocationAnalysisService
    {
        private readonly AppDbContext _context;

        public LocationAnalysisService(AppDbContext context)
        {
            _context = context;
        }

        public object Analyze(LocationAnalysisRequest request)
        {
            ValidateRequest(request);

            Polygon analysisPolygon = ReadPolygon(request.PolygonWkt);

            var selectedCategoryIds = request.Criteria
                .Select(x => x.CategoryId)
                .ToList();

            var selectedCategories = _context.PoiCategories
                .AsNoTracking()
                .Where(x =>
                    selectedCategoryIds.Contains(x.Id) &&
                    x.IsActive &&
                    !x.IsDeleted)
                .ToList();

            if (selectedCategories.Count != selectedCategoryIds.Count)
            {
                throw new Exception(
                    "Seçilen kategorilerden biri bulunamadı veya aktif değil.");
            }

            var categoryScoreMap = new Dictionary<int, int>();

            foreach (var criterion in request.Criteria)
            {
                var selectedCategory = selectedCategories
                    .First(x => x.Id == criterion.CategoryId);

                var categoryIdsForCriterion = new List<int>
                {
                    selectedCategory.Id
                };

                if (selectedCategory.ParentCategoryId == null)
                {
                    var subCategoryIds = _context.PoiCategories
                        .AsNoTracking()
                        .Where(x =>
                            x.ParentCategoryId == selectedCategory.Id &&
                            x.IsActive &&
                            !x.IsDeleted)
                        .Select(x => x.Id)
                        .ToList();

                    categoryIdsForCriterion.AddRange(subCategoryIds);
                }

                foreach (var categoryId in categoryIdsForCriterion)
                {
                    if (categoryScoreMap.ContainsKey(categoryId))
                    {
                        throw new Exception(
                            "Seçilen kriterler birbiriyle çakışıyor. " +
                            "Bir ana kategori seçildiğinde onun alt kategorisini " +
                            "ayrıca seçmeyin.");
                    }

                    categoryScoreMap.Add(categoryId, criterion.Score);
                }
            }

            var analysisCategoryIds = categoryScoreMap.Keys.ToList();

            var pois = _context.Pois
                .AsNoTracking()
                .Include(x => x.Category)
                    .ThenInclude(x => x!.ParentCategory)
                .Where(x =>
                    x.IsActive &&
                    !x.IsDeleted &&
                    analysisCategoryIds.Contains(x.CategoryId) &&
                    analysisPolygon.Covers(x.Geometry))
                .OrderBy(x => x.Name)
                .ToList();

            var poiIds = pois
                .Select(x => x.Id)
                .ToList();

            var reviewStatistics = _context.PoiReviews
                .AsNoTracking()
                .Where(x =>
                    poiIds.Contains(x.PoiId) &&
                    x.IsActive &&
                    !x.IsDeleted)
                .GroupBy(x => x.PoiId)
                .Select(group => new
                {
                    PoiId = group.Key,
                    AverageScore = group.Average(x => (double)x.Score),
                    ReviewCount = group.Count()
                })
                .ToList();

            var reviewStatisticsMap = reviewStatistics
                .ToDictionary(
                    x => x.PoiId,
                    x => new
                    {
                        AverageScore = Math.Round(x.AverageScore, 1),
                        x.ReviewCount
                    });

            var wktWriter = new WKTWriter();

            var poiResults = pois
                .Select(x =>
                {
                    int criterionScore = categoryScoreMap[x.CategoryId];

                    double averageReviewScore = reviewStatisticsMap
                        .TryGetValue(x.Id, out var statistics)
                            ? statistics.AverageScore
                            : 0;

                    int reviewCount = reviewStatisticsMap
                        .TryGetValue(x.Id, out var reviewInfo)
                            ? reviewInfo.ReviewCount
                            : 0;

                    double calculatedScore = Math.Round(
                        criterionScore * (averageReviewScore / 5.0),
                        1);

                    return new
                    {
                        x.Id,
                        x.Name,
                        x.CategoryId,

                        CategoryName = x.Category?.Name ?? "",

                        ParentCategoryId =
                            x.Category?.ParentCategoryId,

                        ParentCategoryName =
                            x.Category?.ParentCategory?.Name,

                        Score = calculatedScore,
                        CriterionScore = criterionScore,
                        AverageReviewScore = averageReviewScore,
                        ReviewCount = reviewCount,

                        x.WorkingHours,
                        x.UserId,
                        x.CreatedDate,

                        Wkt = wktWriter.Write(x.Geometry),

                        Longitude = x.Geometry.X,
                        Latitude = x.Geometry.Y
                    };
                })
                .ToList();

            var criterionResults = request.Criteria
                .Select(criterion =>
                {
                    var category = selectedCategories
                        .First(x => x.Id == criterion.CategoryId);

                    var criterionCategoryIds = new List<int>
                    {
                        category.Id
                    };

                    if (category.ParentCategoryId == null)
                    {
                        criterionCategoryIds.AddRange(
                            _context.PoiCategories
                                .AsNoTracking()
                                .Where(x =>
                                    x.ParentCategoryId == category.Id &&
                                    x.IsActive &&
                                    !x.IsDeleted)
                                .Select(x => x.Id)
                                .ToList()
                        );
                    }

                    var criterionPois = poiResults
                        .Where(x =>
                            criterionCategoryIds.Contains(x.CategoryId))
                        .ToList();

                    int poiCount = criterionPois.Count;
                    int reviewedPoiCount = criterionPois.Count(x => x.ReviewCount > 0);

                    double criterionTotalScore = Math.Round(
                        criterionPois.Sum(x => x.Score),
                        1);

                    double criterionAverageReviewScore =
                        reviewedPoiCount > 0
                            ? Math.Round(
                                criterionPois
                                    .Where(x => x.ReviewCount > 0)
                                    .Average(x => x.AverageReviewScore),
                                1)
                            : 0;

                    return new
                    {
                        criterion.CategoryId,
                        CategoryName = category.Name,
                        criterion.Score,
                        PoiCount = poiCount,
                        ReviewedPoiCount = reviewedPoiCount,
                        AverageReviewScore = criterionAverageReviewScore,
                        TotalCalculatedScore = criterionTotalScore
                    };
                })
                .ToList();

            double totalPoiScore = Math.Round(
                poiResults.Sum(x => x.Score),
                1);

            int totalReviewCount = poiResults.Sum(x => x.ReviewCount);
            int reviewedPoiCount = poiResults.Count(x => x.ReviewCount > 0);

            return new
            {
                Message = "Konum analizi başarıyla tamamlandı.",
                PolygonWkt = request.PolygonWkt,
                CriteriaCount = request.Criteria.Count,
                CriteriaTotalScore = request.Criteria.Sum(x => x.Score),
                MatchedPoiCount = poiResults.Count,
                ReviewedPoiCount = reviewedPoiCount,
                TotalReviewCount = totalReviewCount,
                TotalPoiScore = totalPoiScore,
                Criteria = criterionResults,
                Pois = poiResults
            };
        }

        private static void ValidateRequest(LocationAnalysisRequest request)
        {
            if (request == null)
            {
                throw new Exception("Analiz isteği boş olamaz.");
            }

            if (string.IsNullOrWhiteSpace(request.PolygonWkt))
            {
                throw new Exception(
                    "Analiz yapılacak hedef bölge zorunludur.");
            }

            if (request.Criteria == null)
            {
                throw new Exception(
                    "Analiz kriterleri zorunludur.");
            }

            if (request.Criteria.Count < 2 ||
                request.Criteria.Count > 5)
            {
                throw new Exception(
                    "En az 2, en fazla 5 kriter seçmelisiniz.");
            }

            if (request.Criteria.Any(x => x.CategoryId <= 0))
            {
                throw new Exception(
                    "Geçerli bir kategori seçmelisiniz.");
            }

            if (request.Criteria.Any(x =>
                    x.Score <= 0 ||
                    x.Score > 100))
            {
                throw new Exception(
                    "Her kriterin puanı 1 ile 100 arasında olmalıdır.");
            }

            if (request.Criteria
                    .GroupBy(x => x.CategoryId)
                    .Any(x => x.Count() > 1))
            {
                throw new Exception(
                    "Aynı kategori birden fazla kez seçilemez.");
            }

            int totalScore = request.Criteria.Sum(x => x.Score);

            if (totalScore != 100)
            {
                throw new Exception(
                    $"Kriter puanlarının toplamı 100 olmalıdır. " +
                    $"Mevcut toplam: {totalScore}");
            }
        }

        private static Polygon ReadPolygon(string polygonWkt)
        {
            Geometry geometry;

            try
            {
                var reader = new WKTReader();
                geometry = reader.Read(polygonWkt);
            }
            catch
            {
                throw new Exception(
                    "Analiz alanının WKT geometrisi geçersiz.");
            }

            if (geometry is not Polygon polygon)
            {
                throw new Exception(
                    "Analiz alanı yalnızca Polygon tipinde olabilir.");
            }

            if (polygon.IsEmpty)
            {
                throw new Exception(
                    "Analiz alanı boş olamaz.");
            }

            if (!polygon.IsValid)
            {
                throw new Exception(
                    "Çizilen analiz alanı geometrik olarak geçersiz.");
            }

            polygon.SRID = 4326;

            return polygon;
        }
    }
}