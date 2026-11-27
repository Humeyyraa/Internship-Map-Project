using Microsoft.AspNetCore.Authorization;
using MapApi.Data;
using MapApi.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace MapApi.Controllers;

[ApiController]
[Authorize(Policy = "AdminOnly")]
[Route("api/[controller]")]
public class PermissionsController : ControllerBase
{
    private readonly AppDbContext _context;

    public PermissionsController(AppDbContext context)
    {
        _context = context;
    }

    // TÜM YETKİLERİ LİSTELE
    [HttpGet]
    public async Task<IActionResult> GetPermissions()
    {
        var permissions = await _context.Permissions
            .Where(p => !p.IsDeleted)
            .Select(p => new
            {
                p.Id,
                p.Name,
                p.Description,
                p.IsActive,
                p.ModifiedDate
            })
            .ToListAsync();

        return Ok(permissions);
    }

    // YENİ YETKİ EKLE
    [HttpPost]
    public async Task<IActionResult> CreatePermission(Permission permission)
    {
        permission.IsActive = true;
        permission.IsDeleted = false;

        _context.Permissions.Add(permission);
        await _context.SaveChangesAsync();

        return Ok(permission);
    }

    // YETKİ GÜNCELLE
    [HttpPut("{id}")]
    public async Task<IActionResult> UpdatePermission(int id, Permission model)
    {
        var permission = await _context.Permissions.FindAsync(id);

        if (permission == null)
            return NotFound();

        permission.Name = model.Name;
        permission.Description = model.Description;
        permission.IsActive = model.IsActive;
        permission.ModifiedDate = DateTime.UtcNow;

        await _context.SaveChangesAsync();

        return Ok(permission);
    }

    // YETKİ SİL (Soft Delete)
    [HttpDelete("{id}")]
    public async Task<IActionResult> DeletePermission(int id)
    {
        var permission = await _context.Permissions.FindAsync(id);

        if (permission == null)
            return NotFound();

        permission.IsDeleted = true;
        permission.ModifiedDate = DateTime.UtcNow;

        await _context.SaveChangesAsync();

        return Ok();
    }
}