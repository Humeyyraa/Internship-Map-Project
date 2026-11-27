using MapApi.Data;
using MapApi.DTOs;
using MapApi.Models;
using MapApi.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace MapApi.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    public class AuthController : ControllerBase
    {
        private readonly AppDbContext _context;
        private readonly JwtService _jwtService;

        public AuthController(
            AppDbContext context,
            JwtService jwtService
        )
        {
            _context = context;
            _jwtService = jwtService;
        }

        [HttpPost("register")]
        public async Task<IActionResult> Register(RegisterDto request)
        {
            if (string.IsNullOrWhiteSpace(request.Username))
            {
                return BadRequest("Kullanıcı adı boş olamaz.");
            }

            if (string.IsNullOrWhiteSpace(request.Password))
            {
                return BadRequest("Şifre boş olamaz.");
            }

            var normalizedUsername = request.Username.Trim();

            var existingUser = await _context.Users
                .FirstOrDefaultAsync(u =>
                    u.Username == normalizedUsername &&
                    !u.IsDeleted
                );

            if (existingUser != null)
            {
                return BadRequest("Bu kullanıcı adı zaten kayıtlı.");
            }

            var user = new User
            {
                Username = normalizedUsername,
                Password = BCrypt.Net.BCrypt.HashPassword(request.Password),
                Gender = request.Gender,
                Department = request.Department,
                Position = request.Position,
                IsActive = true,
                IsDeleted = false
            };

            _context.Users.Add(user);
            await _context.SaveChangesAsync();

            // Yeni kayıt olan kullanıcıya otomatik olarak "Ziyaretçi" rolü verilir.
            var visitorRole = await _context.Roles
                .FirstOrDefaultAsync(r =>
                    r.Name == "Ziyaretçi" &&
                    r.IsActive &&
                    !r.IsDeleted
                );

            if (visitorRole != null)
            {
                _context.UserRoles.Add(new UserRole
                {
                    UserId = user.Id,
                    RoleId = visitorRole.Id,
                    IsActive = true,
                    IsDeleted = false
                });

                await _context.SaveChangesAsync();
            }

            return Ok(new
            {
                message = "Kayıt başarılı.",
                user.Id
            });
        }

        [HttpPost("login")]
        public async Task<IActionResult> Login(LoginDto request)
        {
            if (string.IsNullOrWhiteSpace(request.Username) ||
                string.IsNullOrWhiteSpace(request.Password))
            {
                return BadRequest("Kullanıcı adı veya şifre hatalı.");
            }

            var normalizedUsername = request.Username.Trim();

            var user = await _context.Users
    .FirstOrDefaultAsync(u =>
        u.Username == normalizedUsername
    );

if (user == null || user.IsDeleted)
{
    return NotFound("Böyle bir kullanıcı bulunamadı.");
}

            if (!user.IsActive)
            {
                return StatusCode(
                    StatusCodes.Status403Forbidden,
                    "Şu an sisteme giriş yetkiniz bulunmuyor."
                );
            }

            var isPasswordValid = BCrypt.Net.BCrypt.Verify(
                request.Password,
                user.Password
            );

            if (!isPasswordValid)
            {
                return BadRequest("Kullanıcı adı veya şifre hatalı.");
            }

            var token = _jwtService.GenerateToken(user);

            return Ok(new
            {
                token
            });
        }
    }
}