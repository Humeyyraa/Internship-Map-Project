using System.Security.Claims;
using MapApi.DTOs;
using MapApi.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace MapApi.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class StopsController : ControllerBase
{
    private readonly IStopService _stopService;

    public StopsController(IStopService stopService)
    {
        _stopService = stopService;
    }

    private int GetUserId()
    {
        var userId = User.FindFirst(
            ClaimTypes.NameIdentifier
        )?.Value;

        if (string.IsNullOrWhiteSpace(userId))
        {
            throw new Exception(
                "Kullanıcı bilgisi bulunamadı."
            );
        }

        if (!int.TryParse(userId, out var parsedUserId))
        {
            throw new Exception(
                "Kullanıcı kimliği geçersiz."
            );
        }

        return parsedUserId;
    }

    [HttpGet]
    public IActionResult GetAll()
    {
        try
        {
            var stops = _stopService.GetAllStops();

            return Ok(stops);
        }
        catch (Exception ex)
        {
            return BadRequest(ex.Message);
        }
    }

    [HttpGet("{id:int}")]
    public IActionResult GetById(int id)
    {
        try
        {
            var stop = _stopService.GetStopById(id);

            if (stop == null)
            {
                return NotFound(
                    "Durak bulunamadı."
                );
            }

            return Ok(stop);
        }
        catch (Exception ex)
        {
            return BadRequest(ex.Message);
        }
    }

    [HttpGet("route/{routeId:int}")]
    public IActionResult GetByRouteId(
        int routeId
    )
    {
        try
        {
            var stops =
                _stopService.GetStopsByRouteId(
                    routeId
                );

            return Ok(stops);
        }
        catch (Exception ex)
        {
            return BadRequest(ex.Message);
        }
    }

    [HttpPost]
    public IActionResult Create(
        [FromBody] StopDto dto
    )
    {
        try
        {
            var result = _stopService.CreateStop(
                dto,
                GetUserId()
            );

            return Ok(result);
        }
        catch (Exception ex)
        {
            return BadRequest(ex.Message);
        }
    }

    [HttpPut("{id:int}")]
    public IActionResult Update(
        int id,
        [FromBody] StopDto dto
    )
    {
        try
        {
            var updated = _stopService.UpdateStop(
                id,
                dto,
                GetUserId()
            );

            if (!updated)
            {
                return NotFound(
                    "Durak bulunamadı."
                );
            }

            return Ok(
                new
                {
                    message =
                        "Durak başarıyla güncellendi."
                }
            );
        }
        catch (Exception ex)
        {
            return BadRequest(ex.Message);
        }
    }

    [HttpDelete("{id:int}")]
    public IActionResult Delete(int id)
    {
        try
        {
            var deleted = _stopService.DeleteStop(
                id,
                GetUserId()
            );

            if (!deleted)
            {
                return NotFound(
                    "Durak bulunamadı."
                );
            }

            return Ok(
                new
                {
                    message =
                        "Durak başarıyla silindi."
                }
            );
        }
        catch (Exception ex)
        {
            return BadRequest(ex.Message);
        }
    }

    [HttpPost("reorder")]
    public IActionResult Reorder(
        [FromBody] StopReorderDto dto
    )
    {
        try
        {
            var reordered =
                _stopService.ReorderStops(
                    dto,
                    GetUserId()
                );

            if (!reordered)
            {
                return NotFound(
                    "Güzergah bulunamadı."
                );
            }

            return Ok(
                new
                {
                    message =
                        "Durak sıralaması başarıyla güncellendi."
                }
            );
        }
        catch (Exception ex)
        {
            return BadRequest(ex.Message);
        }
    }
}