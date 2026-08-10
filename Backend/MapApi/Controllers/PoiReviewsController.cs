using System.Security.Claims;
using MapApi.DTOs;
using MapApi.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace MapApi.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    [Authorize]
    public class PoiReviewsController : ControllerBase
    {
        private readonly IPoiReviewService _poiReviewService;

        public PoiReviewsController(IPoiReviewService poiReviewService)
        {
            _poiReviewService = poiReviewService;
        }

        private int GetUserId()
        {
            var userId = User.FindFirst(ClaimTypes.NameIdentifier)?.Value;

            if (string.IsNullOrWhiteSpace(userId))
                throw new Exception("Kullanıcı bulunamadı.");

            return int.Parse(userId);
        }

        // ⭐ Puan ver veya güncelle
        [HttpPost]
        public IActionResult SaveReview([FromBody] PoiReviewDto dto)
        {
            try
            {
                _poiReviewService.SaveReview(dto, GetUserId());

                return Ok(new
                {
                    message = "Değerlendirme başarıyla kaydedildi."
                });
            }
            catch (Exception ex)
            {
                return BadRequest(new
                {
                    message = ex.Message
                });
            }
        }

        // 💬 Tüm yorumlar
        [HttpGet("{poiId}/reviews")]
        public IActionResult GetReviews(int poiId)
        {
            try
            {
                return Ok(_poiReviewService.GetReviews(poiId));
            }
            catch (Exception ex)
            {
                return BadRequest(new
                {
                    message = ex.Message
                });
            }
        }

        // ⭐ Ortalama puan
        [HttpGet("{poiId}/average")]
        public IActionResult GetAverage(int poiId)
        {
            return Ok(new
            {
                averageScore = _poiReviewService.GetAverageScore(poiId),
                reviewCount = _poiReviewService.GetReviewCount(poiId)
            });
        }
    }
}