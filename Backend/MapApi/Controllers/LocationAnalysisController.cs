using MapApi.DTOs;
using MapApi.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace MapApi.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    [Authorize]
    public class LocationAnalysisController : ControllerBase
    {
        private readonly ILocationAnalysisService _locationAnalysisService;

        public LocationAnalysisController(
            ILocationAnalysisService locationAnalysisService)
        {
            _locationAnalysisService = locationAnalysisService;
        }

        [HttpPost]
        public IActionResult Analyze(
            [FromBody] LocationAnalysisRequest request)
        {
            try
            {
                var result = _locationAnalysisService.Analyze(request);

                return Ok(result);
            }
            catch (Exception ex)
            {
                return BadRequest(new
                {
                    message = ex.Message
                });
            }
        }
    }
}