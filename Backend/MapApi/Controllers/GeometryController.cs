using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using MapApi.Models;
using MapApi.Services;
using System.Security.Claims;

namespace MapApi.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    [Authorize]
    public class GeometryController : ControllerBase
    {
        private readonly IGeometryService _geometryService;

        public GeometryController(IGeometryService geometryService)
        {
            _geometryService = geometryService;
        }

        private int? GetUserId()
        {
            var userIdClaim = User.FindFirst(ClaimTypes.NameIdentifier)?.Value;

            if (string.IsNullOrEmpty(userIdClaim))
                return null;

            return int.Parse(userIdClaim);
        }

[HttpPost("point")]
public IActionResult SavePoint([FromBody] PointEntity point)
{
    var userId = GetUserId();
    if (userId == null)
        return Unauthorized("Kullanıcı bilgisi bulunamadı.");

    try
    {
        var result = _geometryService.SavePoint(point, userId.Value);
        return Ok(result);
    }
    catch (Exception ex)
    {
        return BadRequest(ex.Message);
    }
}  
      [HttpPost("line")]
public IActionResult SaveLine([FromBody] LineEntity line)
{
    var userId = GetUserId();
    if (userId == null)
        return Unauthorized("Kullanıcı bilgisi bulunamadı.");

    try
    {
        var result = _geometryService.SaveLine(line, userId.Value);
        return Ok(result);
    }
    catch (Exception ex)
    {
        return BadRequest(ex.Message);
    }
}
     [HttpPost("polygon")]
public IActionResult SavePolygon([FromBody] PolygonEntity polygon)
{
    var userId = GetUserId();
    if (userId == null)
        return Unauthorized("Kullanıcı bilgisi bulunamadı.");

    try
    {
        var result = _geometryService.SavePolygon(polygon, userId.Value);
        return Ok(result);
    }
    catch (Exception ex)
    {
        return BadRequest(ex.Message);
    }
}
        [HttpGet("all")]
        public IActionResult GetAllGeometries()
        {
            var userId = GetUserId();
            if (userId == null) return Unauthorized("Kullanıcı bilgisi bulunamadı.");

            var result = _geometryService.GetAllGeometries(userId.Value);
            return Ok(result);
        }

        [HttpDelete("point/{id}")]
        public IActionResult DeletePoint(int id)
        {
            var userId = GetUserId();
            if (userId == null) return Unauthorized("Kullanıcı bilgisi bulunamadı.");

            var result = _geometryService.DeletePoint(id, userId.Value);

            if (!result)
                return NotFound("Point bulunamadı.");

            return Ok("Point başarıyla silindi.");
        }

        [HttpDelete("line/{id}")]
        public IActionResult DeleteLine(int id)
        {
            var userId = GetUserId();
            if (userId == null) return Unauthorized("Kullanıcı bilgisi bulunamadı.");

            var result = _geometryService.DeleteLine(id, userId.Value);

            if (!result)
                return NotFound("Line bulunamadı.");

            return Ok("Line başarıyla silindi.");
        }

        [HttpDelete("polygon/{id}")]
        public IActionResult DeletePolygon(int id)
        {
            var userId = GetUserId();
            if (userId == null) return Unauthorized("Kullanıcı bilgisi bulunamadı.");

            var result = _geometryService.DeletePolygon(id, userId.Value);

            if (!result)
                return NotFound("Polygon bulunamadı.");

            return Ok("Polygon başarıyla silindi.");
        }
        [HttpPut("point/{id}")]
public IActionResult UpdatePointLocation(int id, [FromBody] PointEntity point)
{
    var userId = GetUserId();
    if (userId == null) return Unauthorized("Kullanıcı bilgisi bulunamadı.");

    var result = _geometryService.UpdatePointLocation(id, point.Wkt, userId.Value);

    if (!result)
        return NotFound("Point bulunamadı.");

    return Ok("Point başarıyla güncellendi.");
}

[HttpPut("line/{id}")]
public IActionResult UpdateLineLocation(int id, [FromBody] LineEntity line)
{
    var userId = GetUserId();
    if (userId == null) return Unauthorized("Kullanıcı bilgisi bulunamadı.");

    var result = _geometryService.UpdateLineLocation(id, line.Wkt, userId.Value);

    if (!result)
        return NotFound("Line bulunamadı.");

    return Ok("Line başarıyla güncellendi.");
}

[HttpPut("polygon/{id}")]
public IActionResult UpdatePolygonLocation(int id, [FromBody] PolygonEntity polygon)
{
    var userId = GetUserId();
    if (userId == null) return Unauthorized("Kullanıcı bilgisi bulunamadı.");

    var result = _geometryService.UpdatePolygonLocation(id, polygon.Wkt, userId.Value);

    if (!result)
        return NotFound("Polygon bulunamadı.");

    return Ok("Polygon başarıyla güncellendi.");
}

[HttpPut("point/{id}/info")]
public IActionResult UpdatePointInfo(int id, [FromBody] PointEntity point)
{
    var userId = GetUserId();
    if (userId == null) return Unauthorized("Kullanıcı bilgisi bulunamadı.");

    var result = _geometryService.UpdatePointInfo(id, point, userId.Value);

    if (!result)
        return NotFound("Point bulunamadı.");

    return Ok("Point bilgileri başarıyla güncellendi.");
}

[HttpPut("line/{id}/info")]
public IActionResult UpdateLineInfo(int id, [FromBody] LineEntity line)
{
    var userId = GetUserId();
    if (userId == null) return Unauthorized("Kullanıcı bilgisi bulunamadı.");

    var result = _geometryService.UpdateLineInfo(id, line, userId.Value);

    if (!result)
        return NotFound("Line bulunamadı.");

    return Ok("Line bilgileri başarıyla güncellendi.");
}

[HttpPut("polygon/{id}/info")]
public IActionResult UpdatePolygonInfo(int id, [FromBody] PolygonEntity polygon)
{
    var userId = GetUserId();
    if (userId == null) return Unauthorized("Kullanıcı bilgisi bulunamadı.");

    var result = _geometryService.UpdatePolygonInfo(id, polygon, userId.Value);

    if (!result)
        return NotFound("Polygon bulunamadı.");

    return Ok("Polygon bilgileri başarıyla güncellendi.");
}
[HttpGet("query")]
public IActionResult QueryGeometries(
    [FromQuery] string? name,
    [FromQuery] string? type,
    [FromQuery] DateTime? startDate,
    [FromQuery] DateTime? endDate,
    [FromQuery] string? sortBy,
    [FromQuery] string? sortDir
)
{
    var userId = GetUserId();
    if (userId == null) return Unauthorized("Kullanıcı bilgisi bulunamadı.");

    var result = _geometryService.QueryGeometries(
        userId.Value,
        name,
        type,
        startDate,
        endDate,
        sortBy,
        sortDir
    );

    return Ok(result);
}
    }
}