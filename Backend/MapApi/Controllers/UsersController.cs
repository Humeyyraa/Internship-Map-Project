using Microsoft.AspNetCore.Authorization;
using MapApi.Data;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace MapApi.Controllers;

[ApiController]
[Authorize(Policy = "AdminOnly")]
[Route("api/[controller]")]
public class UsersController : ControllerBase
{
    private readonly AppDbContext _context;

    public UsersController(AppDbContext context)
    {
        _context = context;
    }

    [HttpGet]
    public async Task<IActionResult> GetUsers()
    {
        var users = await _context.Users
            .Where(u => !u.IsDeleted)
            .Select(u => new
            {
                u.Id,
                u.Username,
                u.Gender,
                u.Department,
                u.Position,
                u.IsActive,
                u.ModifiedDate
            })
            .OrderBy(u => u.Id)
            .ToListAsync();

        return Ok(users);
    }

    [HttpGet("{id}/inventory-summary")]
    public async Task<IActionResult> GetUserInventorySummary(int id)
    {
        var user = await _context.Users
            .FirstOrDefaultAsync(u =>
                u.Id == id &&
                !u.IsDeleted
            );

        if (user == null)
        {
            return NotFound("Kullanıcı bulunamadı.");
        }

        var pointCount = await _context.Points.CountAsync(x =>
            x.UserId == id
        );

        var lineCount = await _context.Lines.CountAsync(x =>
            x.UserId == id
        );

        var polygonCount = await _context.Polygons.CountAsync(x =>
            x.UserId == id
        );

        return Ok(new
        {
            user.Id,
            user.Username,
            pointCount,
            lineCount,
            polygonCount,
            totalCount = pointCount + lineCount + polygonCount
        });
    }

    [HttpGet("{id}/inventory-details/point")]
    public async Task<IActionResult> GetPointDetails(int id)
    {
        var userExists = await _context.Users.AnyAsync(u =>
            u.Id == id &&
            !u.IsDeleted
        );

        if (!userExists)
        {
            return NotFound("Kullanıcı bulunamadı.");
        }

        var points = await _context.Points
            .Where(x => x.UserId == id)
            .OrderByDescending(x => x.CreatedDate)
            .Select(x => new
            {
                x.Id,
                x.Name,
                x.Color,
                x.Note,
                x.CoordinateInfo,
                x.CreatedDate
            })
            .ToListAsync();

        return Ok(points);
    }

    [HttpGet("{id}/inventory-details/line")]
    public async Task<IActionResult> GetLineDetails(int id)
    {
        var userExists = await _context.Users.AnyAsync(u =>
            u.Id == id &&
            !u.IsDeleted
        );

        if (!userExists)
        {
            return NotFound("Kullanıcı bulunamadı.");
        }

        var lines = await _context.Lines
            .Where(x => x.UserId == id)
            .OrderByDescending(x => x.CreatedDate)
            .Select(x => new
            {
                x.Id,
                x.Name,
                x.Color,
                x.Note,
                x.CoordinateInfo,
                x.CreatedDate
            })
            .ToListAsync();

        return Ok(lines);
    }

    [HttpGet("{id}/inventory-details/polygon")]
    public async Task<IActionResult> GetPolygonDetails(int id)
    {
        var userExists = await _context.Users.AnyAsync(u =>
            u.Id == id &&
            !u.IsDeleted
        );

        if (!userExists)
        {
            return NotFound("Kullanıcı bulunamadı.");
        }

        var polygons = await _context.Polygons
            .Where(x => x.UserId == id)
            .OrderByDescending(x => x.CreatedDate)
            .Select(x => new
            {
                x.Id,
                x.Name,
                x.Color,
                x.Note,
                x.CoordinateInfo,
                x.CreatedDate
            })
            .ToListAsync();

        return Ok(polygons);
    }

    [HttpPut("{id}/status")]
    public async Task<IActionResult> ChangeUserStatus(int id)
    {
        var user = await _context.Users
            .FirstOrDefaultAsync(u =>
                u.Id == id &&
                !u.IsDeleted
            );

        if (user == null)
        {
            return NotFound("Kullanıcı bulunamadı.");
        }

        user.IsActive = !user.IsActive;
        user.ModifiedDate = DateTime.UtcNow;

        await _context.SaveChangesAsync();

        return Ok(new
        {
            user.Id,
            user.Username,
            user.IsActive,
            message = user.IsActive
                ? "Kullanıcı aktif hale getirildi."
                : "Kullanıcı pasif hale getirildi."
        });
    }

    [HttpDelete("{id}")]
    public async Task<IActionResult> DeleteUser(int id)
    {
        var user = await _context.Users
            .FirstOrDefaultAsync(u =>
                u.Id == id &&
                !u.IsDeleted
            );

        if (user == null)
        {
            return NotFound("Kullanıcı bulunamadı.");
        }

        user.IsDeleted = true;
        user.IsActive = false;
        user.ModifiedDate = DateTime.UtcNow;

        await _context.SaveChangesAsync();

        return Ok(new
        {
            message = "Kullanıcı başarıyla silindi."
        });
    }
}