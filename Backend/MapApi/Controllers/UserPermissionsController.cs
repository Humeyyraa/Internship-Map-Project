using Microsoft.AspNetCore.Authorization;
using MapApi.DTOs;
using MapApi.Data;
using MapApi.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace MapApi.Controllers;

[ApiController]
[Route("api/[controller]")]
public class UserPermissionsController : ControllerBase
{
    private readonly AppDbContext _context;

    public UserPermissionsController(AppDbContext context)
    {
        _context = context;
    }

    [Authorize(Policy = "AdminOnly")]
    [HttpGet]
    public async Task<IActionResult> GetUserPermissions()
    {
        var userPermissions = await _context.UserPermissions
            .Where(up => !up.IsDeleted)
            .Join(_context.Users,
                up => up.UserId,
                u => u.Id,
                (up, u) => new { up, u })
            .Join(_context.Permissions,
                x => x.up.PermissionId,
                p => p.Id,
                (x, p) => new
                {
                    x.up.Id,
                    x.up.UserId,
                    Username = x.u.Username,
                    x.up.PermissionId,
                    PermissionName = p.Name,
                    PermissionDescription = p.Description,
                    x.up.IsActive
                })
            .ToListAsync();

        return Ok(userPermissions);
    }

   [Authorize(Policy = "AdminOnly")]
   [HttpGet("user/{userId}/role-permissions")]
public async Task<IActionResult> GetRolePermissionsOfUser(int userId)
{
    var roleIds = await _context.UserRoles
        .Where(ur =>
            ur.UserId == userId &&
            ur.IsActive &&
            !ur.IsDeleted)
        .Select(ur => ur.RoleId)
        .ToListAsync();

    var permissions = await _context.RolePermissions
        .Where(rp =>
            roleIds.Contains(rp.RoleId) &&
            rp.IsActive &&
            !rp.IsDeleted)
        .Join(
            _context.Permissions,
            rp => rp.PermissionId,
            p => p.Id,
            (rp, p) => p
        )
        .Where(p =>
            p.IsActive &&
            !p.IsDeleted)
        .Select(p => new
        {
            p.Id,
            p.Name,
            p.Description,
            Source = "Rolden geliyor"
        })
        .Distinct()
        .ToListAsync();

    return Ok(permissions);
}
    [Authorize(Policy = "AdminOnly")]
    [HttpPost("bulk")]
    public async Task<IActionResult> AssignUserPermissionsBulk([FromBody] UserPermissionBulkDto dto)
    {
        var rolePermissionIds = await _context.UserRoles
            .Where(ur => ur.UserId == dto.UserId && !ur.IsDeleted)
            .Join(_context.RolePermissions,
                ur => ur.RoleId,
                rp => rp.RoleId,
                (ur, rp) => rp)
            .Where(rp => !rp.IsDeleted)
            .Select(rp => rp.PermissionId)
            .Distinct()
            .ToListAsync();

        var allowedExtraPermissionIds = dto.PermissionIds
            .Where(id => !rolePermissionIds.Contains(id))
            .ToList();

        var oldPermissions = await _context.UserPermissions
            .Where(up => up.UserId == dto.UserId && !up.IsDeleted)
            .ToListAsync();

        foreach (var item in oldPermissions)
        {
            item.IsDeleted = true;
            item.ModifiedDate = DateTime.UtcNow;
        }

        foreach (var permissionId in allowedExtraPermissionIds)
        {
            _context.UserPermissions.Add(new UserPermission
            {
                UserId = dto.UserId,
                PermissionId = permissionId,
                IsActive = true,
                IsDeleted = false
            });
        }

        await _context.SaveChangesAsync();

        return Ok("Kullanıcı yetkileri güncellendi.");
    }
[Authorize]
[HttpGet("user/{userId}/all-permissions")]
public async Task<IActionResult> GetAllPermissionsOfUser(int userId)
{
    // Giriş yapan kullanıcı sadece kendi yetkilerini görebilir; admin herkesinkini görebilir.
    var currentUserId = User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value;
    var isAdmin = User.Identity?.Name == "admin";
    if (!isAdmin && currentUserId != userId.ToString())
    {
        return Forbid();
    }

    var rolePermissionNames = await _context.UserRoles
        .Where(ur => ur.UserId == userId && !ur.IsDeleted)
        .Join(_context.RolePermissions,
            ur => ur.RoleId,
            rp => rp.RoleId,
            (ur, rp) => rp)
        .Where(rp => !rp.IsDeleted)
        .Join(_context.Permissions,
            rp => rp.PermissionId,
            p => p.Id,
            (rp, p) => p.Name)
        .ToListAsync();

    var userPermissionNames = await _context.UserPermissions
        .Where(up => up.UserId == userId && !up.IsDeleted)
        .Join(_context.Permissions,
            up => up.PermissionId,
            p => p.Id,
            (up, p) => p.Name)
        .ToListAsync();

    var allPermissions = rolePermissionNames
        .Concat(userPermissionNames)
        .Distinct()
        .ToList();

    return Ok(allPermissions);
}
}