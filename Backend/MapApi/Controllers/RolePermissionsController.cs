using Microsoft.AspNetCore.Authorization;
using MapApi.DTOs;
using MapApi.Data;
using MapApi.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace MapApi.Controllers;

[ApiController]
[Authorize(Policy = "AdminOnly")]
[Route("api/[controller]")]
public class RolePermissionsController : ControllerBase
{
    private readonly AppDbContext _context;

    public RolePermissionsController(AppDbContext context)
    {
        _context = context;
    }

    [HttpGet]
    public async Task<IActionResult> GetRolePermissions()
    {
        var rolePermissions = await _context.RolePermissions
            .Where(rp => !rp.IsDeleted)
            .Join(
                _context.Roles,
                rp => rp.RoleId,
                r => r.Id,
                (rp, r) => new { rp, r }
            )
            .Join(
                _context.Permissions,
                x => x.rp.PermissionId,
                p => p.Id,
                (x, p) => new
                {
                    x.rp.Id,
                    x.rp.RoleId,
                    RoleName = x.r.Name,
                    x.rp.PermissionId,
                    PermissionName = p.Name,
                    PermissionDescription = p.Description,
                    x.rp.IsActive
                }
            )
            .ToListAsync();

        return Ok(rolePermissions);
    }

    [HttpPost]
    public async Task<IActionResult> AssignPermissionToRole([FromBody] RolePermission rolePermission)
    {
        var existing = await _context.RolePermissions
            .FirstOrDefaultAsync(rp =>
                rp.RoleId == rolePermission.RoleId &&
                rp.PermissionId == rolePermission.PermissionId &&
                !rp.IsDeleted
            );

        if (existing != null)
        {
            return BadRequest("Bu yetki bu role zaten atanmış.");
        }

        rolePermission.IsActive = true;
        rolePermission.IsDeleted = false;

        _context.RolePermissions.Add(rolePermission);
        await _context.SaveChangesAsync();

        return Ok(rolePermission);
    }

    [HttpDelete("{id}")]
    public async Task<IActionResult> DeleteRolePermission(int id)
    {
        var rolePermission = await _context.RolePermissions.FindAsync(id);

        if (rolePermission == null)
            return NotFound();

        rolePermission.IsDeleted = true;
        rolePermission.ModifiedDate = DateTime.UtcNow;

        await _context.SaveChangesAsync();

        return Ok();
    }

    [HttpPost("bulk")]
public async Task<IActionResult> AssignPermissionsBulk([FromBody] RolePermissionBulkDto dto)
{
    var oldPermissions = await _context.RolePermissions
        .Where(rp => rp.RoleId == dto.RoleId && !rp.IsDeleted)
        .ToListAsync();

    foreach (var item in oldPermissions)
    {
        item.IsDeleted = true;
        item.ModifiedDate = DateTime.UtcNow;
    }

    foreach (var permissionId in dto.PermissionIds)
    {
        var rolePermission = new RolePermission
        {
            RoleId = dto.RoleId,
            PermissionId = permissionId,
            IsActive = true,
            IsDeleted = false
        };

        _context.RolePermissions.Add(rolePermission);
    }

    await _context.SaveChangesAsync();

    return Ok("Rol yetkileri güncellendi.");
}
}