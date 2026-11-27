using Microsoft.AspNetCore.Authorization;
using MapApi.Data;
using MapApi.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace MapApi.Controllers;

[ApiController]
[Authorize(Policy = "AdminOnly")]
[Route("api/[controller]")]
public class RolesController : ControllerBase
{
    private readonly AppDbContext _context;

    public RolesController(AppDbContext context)
    {
        _context = context;
    }

    [HttpGet]
    public async Task<IActionResult> GetRoles()
    {
        var roles = await _context.Roles
            .Where(r => !r.IsDeleted)
            .OrderBy(r => r.Id)
            .Select(r => new
            {
                r.Id,
                r.Name,
                r.Description,
                r.IsActive,
                r.ModifiedDate
            })
            .ToListAsync();

        return Ok(roles);
    }

    [HttpPost]
    public async Task<IActionResult> CreateRole([FromBody] Role role)
    {
        if (string.IsNullOrWhiteSpace(role.Name))
        {
            return BadRequest("Rol adı boş olamaz.");
        }

        var existingRole = await _context.Roles
            .FirstOrDefaultAsync(r => r.Name == role.Name && !r.IsDeleted);

        if (existingRole != null)
        {
            return BadRequest("Bu rol zaten mevcut.");
        }

        role.IsActive = true;
        role.IsDeleted = false;

        _context.Roles.Add(role);
        await _context.SaveChangesAsync();

        return Ok(role);
    }
}