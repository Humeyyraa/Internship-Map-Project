using MapApi.Data;
using MapApi.DTOs;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace MapApi.Controllers;

[ApiController]
[Route("api/[controller]")]
public class AdminController : ControllerBase
{
    private readonly AppDbContext _context;

    public AdminController(AppDbContext context)
    {
        _context = context;
    }

    [HttpPost("login")]
    public async Task<IActionResult> AdminLogin([FromBody] AdminLoginDto dto)
    {
        var adminUser = await _context.Users
            .FirstOrDefaultAsync(u =>
                u.Username == "admin" &&
                u.IsActive == true &&
                u.IsDeleted == false
            );

        if (adminUser == null)
        {
            return Unauthorized("Admin kullanıcısı bulunamadı.");
        }

        bool isPasswordValid = BCrypt.Net.BCrypt.Verify(dto.Password, adminUser.Password);

if (!isPasswordValid)
{
    return Unauthorized("Admin şifresi hatalı.");
}

        return Ok(new
        {
            message = "Admin girişi başarılı."
        });
    }
}