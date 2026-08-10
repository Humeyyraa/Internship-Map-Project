using MapApi.DTOs;
using MapApi.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace MapApi.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class TransitRoutesController : ControllerBase
{
    private readonly ITransitRouteService
        _transitRouteService;

    public TransitRoutesController(
        ITransitRouteService transitRouteService
    )
    {
        _transitRouteService =
            transitRouteService;
    }

    /*
     * POST:
     * api/TransitRoutes/plan
     */
    [HttpPost("plan")]
    public async Task<IActionResult> PlanRoute(
        [FromBody] TransitRouteRequestDto request,
        CancellationToken cancellationToken
    )
    {
        try
        {
            var alternatives =
                await _transitRouteService
                    .PlanRouteAsync(
                        request,
                        cancellationToken
                    );

            if (alternatives.Count == 0)
            {
                return NotFound(
                    new
                    {
                        message =
                            "Başlangıç ve varış noktaları arasında uygun toplu taşıma güzergahı bulunamadı."
                    }
                );
            }

            return Ok(
                new
                {
                    alternativeCount =
                        alternatives.Count,

                    alternatives
                }
            );
        }
        catch (ArgumentException exception)
        {
            return BadRequest(
                new
                {
                    message = exception.Message
                }
            );
        }
        catch (OperationCanceledException)
        {
            return StatusCode(
                499,
                new
                {
                    message =
                        "Toplu taşıma rota isteği iptal edildi."
                }
            );
        }
        catch (Exception exception)
        {
            return StatusCode(
                StatusCodes
                    .Status500InternalServerError,
                new
                {
                    message =
                        "Toplu taşıma rotası hesaplanırken bir hata oluştu.",

                    detail =
                        exception.Message
                }
            );
        }
    }
}