using System.Security.Claims;
using MapApi.DTOs;
using MapApi.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace MapApi.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class PoisController : ControllerBase
{
    private readonly IPoiService _poiService;

    public PoisController(IPoiService poiService)
    {
        _poiService = poiService;
    }

    private int GetUserId()
    {
        var userId = User.FindFirst(ClaimTypes.NameIdentifier)?.Value;

        if (string.IsNullOrWhiteSpace(userId))
            throw new Exception("Kullanıcı bulunamadı.");

        return int.Parse(userId);
    }

    [HttpGet]
    public IActionResult GetAll()
    {
        return Ok(_poiService.GetAllPois());
    }

    [HttpGet("{id}")]
    public IActionResult GetById(int id)
    {
        var poi = _poiService.GetPoiById(id);

        if (poi == null)
            return NotFound("POI bulunamadı.");

        return Ok(poi);
    }

    [HttpPost]
    public IActionResult Create([FromBody] PoiDto dto)
    {
        try
        {
            var result = _poiService.CreatePoi(dto, GetUserId());

            return Ok(result);
        }
        catch (Exception ex)
        {
            return BadRequest(ex.Message);
        }
    }

    [HttpPut("{id}")]
    public IActionResult Update(int id, [FromBody] PoiDto dto)
    {
        try
        {
            var result = _poiService.UpdatePoi(id, dto, GetUserId());

            if (!result)
                return NotFound();

            return Ok("POI güncellendi.");
        }
        catch (Exception ex)
        {
            return BadRequest(ex.Message);
        }
    }

    [HttpDelete("{id}")]
    public IActionResult Delete(int id)
    {
        try
        {
            var result = _poiService.DeletePoi(id, GetUserId());

            if (!result)
                return NotFound();

            return Ok("POI silindi.");
        }
        catch (Exception ex)
        {
            return BadRequest(ex.Message);
        }
    }
}