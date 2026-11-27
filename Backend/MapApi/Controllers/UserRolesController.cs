using Microsoft.AspNetCore.Authorization;
using MapApi.Data;
using MapApi.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace MapApi.Controllers;

[ApiController]
[Authorize(Policy = "AdminOnly")]
[Route("api/[controller]")]
public class UserRolesController : ControllerBase
{
    private readonly AppDbContext _context;

    public UserRolesController(AppDbContext context)
    {
        _context = context;
    }

    [HttpGet]
    public async Task<IActionResult> GetUserRoles()
    {
        var userRoles = await _context.UserRoles
            .Where(ur => !ur.IsDeleted)
            .Join(
                _context.Users,
                ur => ur.UserId,
                u => u.Id,
                (ur, u) => new { ur, u }
            )
            .Join(
                _context.Roles,
                x => x.ur.RoleId,
                r => r.Id,
                (x, r) => new
                {
                    x.ur.Id,
                    x.ur.UserId,
                    Username = x.u.Username,
                    x.ur.RoleId,
                    RoleName = r.Name,
                    x.ur.IsActive
                }
            )
            .ToListAsync();

        return Ok(userRoles);
    }

    [HttpPost]
    public async Task<IActionResult> AssignRole([FromBody] UserRole userRole)
    {
        var existing = await _context.UserRoles
            .FirstOrDefaultAsync(ur =>
                ur.UserId == userRole.UserId &&
                ur.RoleId == userRole.RoleId &&
                !ur.IsDeleted
            );

        if (existing != null)
        {
            return BadRequest("Bu kullanıcıya bu rol zaten atanmış.");
        }

        userRole.IsActive = true;
        userRole.IsDeleted = false;

        _context.UserRoles.Add(userRole);
        await _context.SaveChangesAsync();

        return Ok(userRole);
    }
}