using MapApi.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace MapApi.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize(Policy = "AdminOnly")]
public class AdminDashboardController : ControllerBase
{
    private readonly AppDbContext _context;

    public AdminDashboardController(AppDbContext context)
    {
        _context = context;
    }

    [HttpGet("inventory-summary")]
    public async Task<IActionResult> GetInventorySummary()
    {
        var pointCount = await _context.Points.CountAsync();

        var lineCount = await _context.Lines.CountAsync();

        var polygonCount = await _context.Polygons.CountAsync();

        return Ok(new
        {
            pointCount,
            lineCount,
            polygonCount,
            totalCount = pointCount + lineCount + polygonCount
        });
    }
}