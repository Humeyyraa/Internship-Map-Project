using System.Security.Claims;
using MapApi.Data;
using MapApi.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace MapApi.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class VehicleSimulationController : ControllerBase
{
    private const string SimulationPermission =
        "VehicleSimulation.Manage";

    private readonly IVehicleSimulationService _vehicleSimulationService;
    private readonly AppDbContext _context;

    public VehicleSimulationController(
        IVehicleSimulationService vehicleSimulationService,
        AppDbContext context)
    {
        _vehicleSimulationService = vehicleSimulationService;
        _context = context;
    }

    [HttpPost("routes/{routeId:int}/start")]
    public async Task<IActionResult> StartSimulation(int routeId)
    {
        try
        {
            var userId = GetCurrentUserId();

            var hasPermission = await UserHasPermissionAsync(
                userId,
                SimulationPermission
            );

            if (!hasPermission)
            {
                return StatusCode(
                    StatusCodes.Status403Forbidden,
                    new
                    {
                        message =
                            "Araç simülasyonu başlatma yetkiniz bulunmuyor."
                    }
                );
            }

            var result =
                await _vehicleSimulationService.StartAsync(
                    routeId,
                    userId
                );

            return Ok(result);
        }
        catch (Exception ex)
        {
            return BadRequest(new
            {
                message = ex.Message
            });
        }
    }

    [HttpPost("routes/{routeId:int}/stop")]
    public async Task<IActionResult> StopSimulation(int routeId)
    {
        try
        {
            var userId = GetCurrentUserId();

            var hasPermission = await UserHasPermissionAsync(
                userId,
                SimulationPermission
            );

            if (!hasPermission)
            {
                return StatusCode(
                    StatusCodes.Status403Forbidden,
                    new
                    {
                        message =
                            "Araç simülasyonunu durdurma yetkiniz bulunmuyor."
                    }
                );
            }

            var result =
                await _vehicleSimulationService.StopAsync(
                    routeId,
                    userId
                );

            return Ok(result);
        }
        catch (Exception ex)
        {
            return BadRequest(new
            {
                message = ex.Message
            });
        }
    }

    [HttpGet("routes/{routeId:int}/status")]
    public async Task<IActionResult> GetSimulationStatus(int routeId)
    {
        var result =
            await _vehicleSimulationService.GetStatusAsync(
                routeId
            );

        if (result == null)
        {
            return NotFound(new
            {
                message =
                    "Bu güzergah için simülasyon kaydı bulunamadı."
            });
        }

        return Ok(result);
    }

    private async Task<bool> UserHasPermissionAsync(
        int userId,
        string permissionName)
    {
        /*
         * Kullanıcıya doğrudan verilmiş aktif yetkiyi kontrol eder.
         */
        var hasDirectPermission =
            await (
                from userPermission in _context.UserPermissions
                join permission in _context.Permissions
                    on userPermission.PermissionId equals permission.Id
                where
                    userPermission.UserId == userId &&
                    userPermission.IsActive &&
                    !userPermission.IsDeleted &&
                    permission.Name == permissionName &&
                    permission.IsActive &&
                    !permission.IsDeleted
                select permission.Id
            ).AnyAsync();

        if (hasDirectPermission)
        {
            return true;
        }

        /*
         * Kullanıcının rollerinden gelen aktif yetkiyi kontrol eder.
         */
        var hasRolePermission =
            await (
                from userRole in _context.UserRoles
                join rolePermission in _context.RolePermissions
                    on userRole.RoleId equals rolePermission.RoleId
                join permission in _context.Permissions
                    on rolePermission.PermissionId equals permission.Id
                where
                    userRole.UserId == userId &&
                    userRole.IsActive &&
                    !userRole.IsDeleted &&
                    rolePermission.IsActive &&
                    !rolePermission.IsDeleted &&
                    permission.Name == permissionName &&
                    permission.IsActive &&
                    !permission.IsDeleted
                select permission.Id
            ).AnyAsync();

        return hasRolePermission;
    }

    private int GetCurrentUserId()
    {
        var userIdValue =
            User.FindFirstValue(
                ClaimTypes.NameIdentifier
            )
            ?? User.FindFirstValue("nameid")
            ?? User.FindFirstValue("sub");

        if (!int.TryParse(
                userIdValue,
                out var userId))
        {
            throw new Exception(
                "Oturum açan kullanıcı bilgisi alınamadı."
            );
        }

        return userId;
    }
}