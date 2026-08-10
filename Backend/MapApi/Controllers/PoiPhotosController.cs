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
    [Authorize]
    public class PoiPhotosController : ControllerBase
    {
        private readonly AppDbContext _context;
        private readonly IWebHostEnvironment _environment;

        private static readonly string[] AllowedContentTypes =
        {
            "image/jpeg",
            "image/png",
            "image/webp"
        };

        private const long MaxFileSize = 5 * 1024 * 1024;

        public PoiPhotosController(
            AppDbContext context,
            IWebHostEnvironment environment)
        {
            _context = context;
            _environment = environment;
        }

        private int? GetCurrentUserId()
        {
            var userIdValue =
                User.FindFirstValue(ClaimTypes.NameIdentifier) ??
                User.FindFirstValue("nameid") ??
                User.FindFirstValue("sub");

            if (int.TryParse(userIdValue, out var userId))
            {
                return userId;
            }

            return null;
        }

        [HttpGet("{poiId:int}")]
        [AllowAnonymous]
        public async Task<IActionResult> GetPoiPhotos(int poiId)
        {
            var poiExists = await _context.Pois.AnyAsync(p =>
                p.Id == poiId &&
                p.IsActive &&
                !p.IsDeleted
            );

            if (!poiExists)
            {
                return NotFound(new
                {
                    message = "POI bulunamadı."
                });
            }

            var photos = await _context.PoiPhotos
                .AsNoTracking()
                .Where(photo =>
                    photo.PoiId == poiId &&
                    photo.IsActive &&
                    !photo.IsDeleted
                )
                .OrderByDescending(photo => photo.CreatedDate)
                .Select(photo => new
                {
                    photo.Id,
                    photo.PoiId,
                    photo.UserId,

                    Username = photo.User != null
                        ? photo.User.Username
                        : "Bilinmeyen kullanıcı",

                    photo.FileName,
                    photo.ContentType,
                    photo.FileSize,
                    photo.CreatedDate,

                    Url =
                        $"{Request.Scheme}://{Request.Host}{photo.FilePath}"
                })
                .ToListAsync();

            return Ok(photos);
        }

        [HttpPost("{poiId:int}")]
        [RequestSizeLimit(MaxFileSize)]
        public async Task<IActionResult> UploadPhoto(
            int poiId,
            IFormFile file)
        {
            var currentUserId = GetCurrentUserId();

            if (currentUserId == null)
            {
                return Unauthorized(new
                {
                    message = "Kullanıcı bilgisi alınamadı."
                });
            }

            var poiExists = await _context.Pois.AnyAsync(p =>
                p.Id == poiId &&
                p.IsActive &&
                !p.IsDeleted
            );

            if (!poiExists)
            {
                return NotFound(new
                {
                    message = "Fotoğraf eklenecek POI bulunamadı."
                });
            }

            if (file == null || file.Length == 0)
            {
                return BadRequest(new
                {
                    message = "Lütfen bir fotoğraf seçin."
                });
            }

            if (file.Length > MaxFileSize)
            {
                return BadRequest(new
                {
                    message = "Fotoğraf en fazla 5 MB olabilir."
                });
            }

            if (!AllowedContentTypes.Contains(
                    file.ContentType,
                    StringComparer.OrdinalIgnoreCase))
            {
                return BadRequest(new
                {
                    message =
                        "Sadece JPG, PNG veya WEBP fotoğraf yüklenebilir."
                });
            }

            var extension = file.ContentType.ToLowerInvariant() switch
            {
                "image/jpeg" => ".jpg",
                "image/png" => ".png",
                "image/webp" => ".webp",
                _ => ""
            };

            if (string.IsNullOrWhiteSpace(extension))
            {
                return BadRequest(new
                {
                    message = "Geçersiz fotoğraf formatı."
                });
            }

            var webRootPath = _environment.WebRootPath;

            if (string.IsNullOrWhiteSpace(webRootPath))
            {
                webRootPath = Path.Combine(
                    _environment.ContentRootPath,
                    "wwwroot"
                );
            }

            var uploadDirectory = Path.Combine(
                webRootPath,
                "uploads",
                "pois"
            );

            Directory.CreateDirectory(uploadDirectory);

            var generatedFileName =
                $"{Guid.NewGuid():N}{extension}";

            var physicalFilePath = Path.Combine(
                uploadDirectory,
                generatedFileName
            );

            await using (var stream = new FileStream(
                physicalFilePath,
                FileMode.Create))
            {
                await file.CopyToAsync(stream);
            }

            var publicFilePath =
                $"/uploads/pois/{generatedFileName}";

            var photo = new PoiPhoto
            {
                PoiId = poiId,
                UserId = currentUserId.Value,

                FileName = generatedFileName,
                FilePath = publicFilePath,
                ContentType = file.ContentType,
                FileSize = file.Length,

                IsActive = true,
                IsDeleted = false,
                CreatedDate = DateTime.UtcNow
            };

            _context.PoiPhotos.Add(photo);
            await _context.SaveChangesAsync();

            var username = await _context.Users
                .Where(user => user.Id == currentUserId.Value)
                .Select(user => user.Username)
                .FirstOrDefaultAsync();

            return Ok(new
            {
                message = "Fotoğraf başarıyla yüklendi.",

                photo = new
                {
                    photo.Id,
                    photo.PoiId,
                    photo.UserId,

                    Username =
                        username ?? "Bilinmeyen kullanıcı",

                    photo.FileName,
                    photo.ContentType,
                    photo.FileSize,
                    photo.CreatedDate,

                    Url =
                        $"{Request.Scheme}://{Request.Host}{photo.FilePath}"
                }
            });
        }

        [HttpDelete("{photoId:int}")]
        public async Task<IActionResult> DeletePhoto(int photoId)
        {
            var currentUserId = GetCurrentUserId();

            if (currentUserId == null)
            {
                return Unauthorized(new
                {
                    message = "Kullanıcı bilgisi alınamadı."
                });
            }

            var photo = await _context.PoiPhotos
                .FirstOrDefaultAsync(p =>
                    p.Id == photoId &&
                    p.IsActive &&
                    !p.IsDeleted
                );

            if (photo == null)
            {
                return NotFound(new
                {
                    message = "Fotoğraf bulunamadı."
                });
            }

            var isAdmin =
                User.IsInRole("Admin") ||
                User.Claims.Any(claim =>
                    claim.Type == ClaimTypes.Role &&
                    claim.Value.Equals(
                        "Admin",
                        StringComparison.OrdinalIgnoreCase
                    )
                );

            if (photo.UserId != currentUserId.Value && !isAdmin)
            {
                return StatusCode(403, new
                {
                    message =
                        "Bu fotoğrafı silme yetkiniz bulunmuyor."
                });
            }

            photo.IsDeleted = true;
            photo.IsActive = false;
            photo.ModifiedDate = DateTime.UtcNow;
            photo.ModifiedUserId = currentUserId.Value;

            await _context.SaveChangesAsync();

            var webRootPath = _environment.WebRootPath;

            if (string.IsNullOrWhiteSpace(webRootPath))
            {
                webRootPath = Path.Combine(
                    _environment.ContentRootPath,
                    "wwwroot"
                );
            }

            var relativePath = photo.FilePath
                .TrimStart('/')
                .Replace(
                    '/',
                    Path.DirectorySeparatorChar
                );

            var physicalFilePath = Path.Combine(
                webRootPath,
                relativePath
            );

            if (System.IO.File.Exists(physicalFilePath))
            {
                System.IO.File.Delete(physicalFilePath);
            }

            return Ok(new
            {
                message = "Fotoğraf başarıyla silindi."
            });
        }
    }
}