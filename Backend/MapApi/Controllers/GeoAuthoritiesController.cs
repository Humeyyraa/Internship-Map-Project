using System.Security.Claims;
using MapApi.Data;
using MapApi.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace MapApi.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class GeoAuthoritiesController : ControllerBase
    {
        private readonly AppDbContext _context;

        public GeoAuthoritiesController(AppDbContext context)
        {
            _context = context;
        }

        [Authorize(Policy = "AdminOnly")]
        [HttpGet]
        public async Task<IActionResult> GetAll()
        {
            var data =
                await (
                    from geoAuthority in _context.GeoAuthorities

                    join user in _context.Users
                        on geoAuthority.UserId equals user.Id
                        into userGroup

                    from user in userGroup.DefaultIfEmpty()

                    join role in _context.Roles
                        on geoAuthority.RoleId equals role.Id
                        into roleGroup

                    from role in roleGroup.DefaultIfEmpty()

                    where !geoAuthority.IsDeleted

                    orderby geoAuthority.Id descending

                    select new
                    {
                        geoAuthority.Id,
                        geoAuthority.Name,

                        geoAuthority.UserId,
                        Username = user != null
                            ? user.Username
                            : null,

                        geoAuthority.RoleId,
                        RoleName = role != null
                            ? role.Name
                            : null,

                        geoAuthority.Wkt,
                        geoAuthority.IsActive,
                        geoAuthority.CreatedDate
                    }
                )
                .ToListAsync();

            return Ok(data);
        }

        [Authorize]
        [HttpGet("my-authorities")]
        public async Task<IActionResult> GetMyAuthorities()
        {
            var userIdClaim =
                User.FindFirstValue(ClaimTypes.NameIdentifier) ??
                User.FindFirstValue(
                    "http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier"
                );

            if (!int.TryParse(userIdClaim, out var userId))
            {
                return Unauthorized(
                    "Kullanıcı kimliği bulunamadı."
                );
            }

            var userExists = await _context.Users.AnyAsync(user =>
                user.Id == userId &&
                !user.IsDeleted &&
                user.IsActive
            );

            if (!userExists)
            {
                return NotFound(
                    "Kullanıcı bulunamadı."
                );
            }

            var userRoleIds = await _context.UserRoles
                .Where(userRole =>
                    userRole.UserId == userId
                )
                .Select(userRole =>
                    userRole.RoleId
                )
                .ToListAsync();

            var authorities =
                await (
                    from geoAuthority in _context.GeoAuthorities

                    join role in _context.Roles
                        on geoAuthority.RoleId equals role.Id
                        into roleGroup

                    from role in roleGroup.DefaultIfEmpty()

                    where
                        geoAuthority.IsActive &&
                        !geoAuthority.IsDeleted &&
                        (
                            geoAuthority.UserId == userId ||
                            (
                                geoAuthority.RoleId.HasValue &&
                                userRoleIds.Contains(
                                    geoAuthority.RoleId.Value
                                )
                            )
                        )

                    orderby geoAuthority.Id descending

                    select new
                    {
                        geoAuthority.Id,
                        geoAuthority.Name,
                        geoAuthority.Wkt,
                        geoAuthority.UserId,
                        geoAuthority.RoleId,
                        geoAuthority.IsActive,
                        geoAuthority.CreatedDate,

                        SourceType =
                            geoAuthority.UserId == userId
                                ? "user"
                                : "role",

                        SourceLabel =
                            geoAuthority.UserId == userId
                                ? "Kullanıcıya özel"
                                : role != null
                                    ? role.Name + " rolünden"
                                    : "Rolden geliyor",

                        RoleName = role != null
                            ? role.Name
                            : null
                    }
                )
                .ToListAsync();

            return Ok(authorities);
        }

        [Authorize(Policy = "AdminOnly")]
        [HttpPost]
        public async Task<IActionResult> Create(
            [FromBody] GeoAuthority dto
        )
        {
            if (string.IsNullOrWhiteSpace(dto.Name))
            {
                return BadRequest(
                    "Alan adı boş olamaz."
                );
            }

            if (string.IsNullOrWhiteSpace(dto.Wkt))
            {
                return BadRequest(
                    "WKT boş olamaz."
                );
            }

            if (dto.UserId == null && dto.RoleId == null)
            {
                return BadRequest(
                    "Kullanıcı veya rol seçilmelidir."
                );
            }

            if (dto.UserId != null && dto.RoleId != null)
            {
                return BadRequest(
                    "Aynı anda hem kullanıcı hem rol seçilemez."
                );
            }

            if (dto.UserId != null)
            {
                var userExists = await _context.Users.AnyAsync(
                    user =>
                        user.Id == dto.UserId.Value &&
                        !user.IsDeleted
                );

                if (!userExists)
                {
                    return NotFound(
                        "Seçilen kullanıcı bulunamadı."
                    );
                }
            }

            if (dto.RoleId != null)
            {
                var roleExists = await _context.Roles.AnyAsync(
                    role =>
                        role.Id == dto.RoleId.Value
                );

                if (!roleExists)
                {
                    return NotFound(
                        "Seçilen rol bulunamadı."
                    );
                }
            }

            var entity = new GeoAuthority
            {
                Name = dto.Name.Trim(),
                UserId = dto.UserId,
                RoleId = dto.RoleId,
                Wkt = dto.Wkt,
                IsActive = true,
                IsDeleted = false,
                CreatedDate = DateTime.UtcNow
            };

            _context.GeoAuthorities.Add(entity);
            await _context.SaveChangesAsync();

            return Ok(new
            {
                entity.Id,
                entity.Name,
                entity.UserId,
                entity.RoleId,
                entity.Wkt,
                entity.IsActive,
                entity.CreatedDate
            });
        }

        [Authorize(Policy = "AdminOnly")]
        [HttpDelete("{id:int}")]
        public async Task<IActionResult> Delete(int id)
        {
            var item = await _context.GeoAuthorities
                .FirstOrDefaultAsync(x =>
                    x.Id == id &&
                    !x.IsDeleted
                );

            if (item == null)
            {
                return NotFound(
                    "Coğrafi yetki alanı bulunamadı."
                );
            }

            item.IsDeleted = true;
            item.IsActive = false;
            item.ModifiedDate = DateTime.UtcNow;

            await _context.SaveChangesAsync();

            return Ok(
                "Coğrafi yetki alanı silindi."
            );
        }
    }
}