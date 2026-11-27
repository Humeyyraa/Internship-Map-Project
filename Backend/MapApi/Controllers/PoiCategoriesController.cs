using Microsoft.AspNetCore.Authorization;
using MapApi.Data;
using MapApi.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace MapApi.Controllers;

public class PoiCategoryCreateRequest
{
    public string Name { get; set; } = "";

    public string Description { get; set; } = "";

    public int? ParentCategoryId { get; set; }

    public bool IsActive { get; set; } = true;
}

public class PoiCategoryUpdateRequest
{
    public string Name { get; set; } = "";

    public string Description { get; set; } = "";

    public int? ParentCategoryId { get; set; }

    public bool IsActive { get; set; } = true;
}

[ApiController]
[Route("api/[controller]")]
public class PoiCategoriesController : ControllerBase
{
    private readonly AppDbContext _context;

    public PoiCategoriesController(AppDbContext context)
    {
        _context = context;
    }

    [HttpGet]
    public async Task<IActionResult> GetCategories()
    {
        var categories = await _context.PoiCategories
            .Where(x => !x.IsDeleted)
            .OrderBy(x => x.ParentCategoryId)
            .ThenBy(x => x.Name)
            .Select(x => new
            {
                x.Id,
                x.Name,
                x.Description,
                x.ParentCategoryId,

                ParentCategoryName = x.ParentCategory != null
                    ? x.ParentCategory.Name
                    : null,

                x.IsActive,
                x.CreatedDate,
                x.ModifiedDate
            })
            .ToListAsync();

        return Ok(categories);
    }

    [Authorize(Policy = "AdminOnly")]
    [HttpPost]
    public async Task<IActionResult> CreateCategory(
        [FromBody] PoiCategoryCreateRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.Name))
        {
            return BadRequest("Kategori adı zorunludur.");
        }

        var categoryName = request.Name.Trim();

        if (request.ParentCategoryId.HasValue)
        {
            var parentCategory = await _context.PoiCategories
                .FirstOrDefaultAsync(x =>
                    x.Id == request.ParentCategoryId.Value &&
                    !x.IsDeleted);

            if (parentCategory == null)
            {
                return BadRequest("Seçilen üst kategori bulunamadı.");
            }

            if (!parentCategory.IsActive)
            {
                return BadRequest(
                    "Pasif bir kategori üst kategori olarak seçilemez.");
            }
        }

        var categoryExists = await _context.PoiCategories
            .AnyAsync(x =>
                x.Name.ToLower() == categoryName.ToLower() &&
                x.ParentCategoryId == request.ParentCategoryId &&
                !x.IsDeleted);

        if (categoryExists)
        {
            return BadRequest(
                "Aynı üst kategori altında bu isimde bir kategori zaten mevcut.");
        }

        var category = new PoiCategory
        {
            Name = categoryName,
            Description = request.Description?.Trim() ?? "",
            ParentCategoryId = request.ParentCategoryId,
            IsActive = request.IsActive,
            IsDeleted = false,
            CreatedDate = DateTime.UtcNow
        };

        _context.PoiCategories.Add(category);
        await _context.SaveChangesAsync();

        return Ok(new
        {
            message = "Kategori başarıyla eklendi.",
            category.Id,
            category.Name,
            category.Description,
            category.ParentCategoryId,
            category.IsActive,
            category.CreatedDate
        });
    }

    [Authorize(Policy = "AdminOnly")]
    [HttpPut("{id:int}")]
    public async Task<IActionResult> UpdateCategory(
        int id,
        [FromBody] PoiCategoryUpdateRequest request)
    {
        var category = await _context.PoiCategories
            .FirstOrDefaultAsync(x =>
                x.Id == id &&
                !x.IsDeleted);

        if (category == null)
        {
            return NotFound("Kategori bulunamadı.");
        }

        if (string.IsNullOrWhiteSpace(request.Name))
        {
            return BadRequest("Kategori adı zorunludur.");
        }

        if (request.ParentCategoryId == id)
        {
            return BadRequest("Bir kategori kendi üst kategorisi olamaz.");
        }

        if (request.ParentCategoryId.HasValue)
        {
            var parentCategory = await _context.PoiCategories
                .FirstOrDefaultAsync(x =>
                    x.Id == request.ParentCategoryId.Value &&
                    !x.IsDeleted);

            if (parentCategory == null)
            {
                return BadRequest("Seçilen üst kategori bulunamadı.");
            }

            if (!parentCategory.IsActive)
            {
                return BadRequest(
                    "Pasif bir kategori üst kategori olarak seçilemez.");
            }

            var parentIsChildOfCurrent = await _context.PoiCategories
                .AnyAsync(x =>
                    x.Id == request.ParentCategoryId.Value &&
                    x.ParentCategoryId == id &&
                    !x.IsDeleted);

            if (parentIsChildOfCurrent)
            {
                return BadRequest(
                    "Bir alt kategori üst kategori olarak seçilemez.");
            }
        }

        var categoryName = request.Name.Trim();

        var duplicateExists = await _context.PoiCategories
            .AnyAsync(x =>
                x.Id != id &&
                x.Name.ToLower() == categoryName.ToLower() &&
                x.ParentCategoryId == request.ParentCategoryId &&
                !x.IsDeleted);

        if (duplicateExists)
        {
            return BadRequest(
                "Aynı üst kategori altında bu isimde başka bir kategori mevcut.");
        }

        category.Name = categoryName;
        category.Description = request.Description?.Trim() ?? "";
        category.ParentCategoryId = request.ParentCategoryId;
        category.IsActive = request.IsActive;
        category.ModifiedDate = DateTime.UtcNow;

        await _context.SaveChangesAsync();

        return Ok(new
        {
            message = "Kategori başarıyla güncellendi.",
            category.Id,
            category.Name,
            category.Description,
            category.ParentCategoryId,
            category.IsActive,
            category.ModifiedDate
        });
    }

    [Authorize(Policy = "AdminOnly")]
    [HttpDelete("{id:int}")]
    public async Task<IActionResult> DeleteCategory(int id)
    {
        var category = await _context.PoiCategories
            .FirstOrDefaultAsync(x =>
                x.Id == id &&
                !x.IsDeleted);

        if (category == null)
        {
            return NotFound("Kategori bulunamadı.");
        }

        var hasActiveSubCategory = await _context.PoiCategories
            .AnyAsync(x =>
                x.ParentCategoryId == id &&
                !x.IsDeleted);

        if (hasActiveSubCategory)
        {
            return BadRequest(
                "Bu kategoriye bağlı alt kategoriler olduğu için silinemez.");
        }

        var hasPoi = await _context.Pois
            .AnyAsync(x =>
                x.CategoryId == id &&
                !x.IsDeleted);

        if (hasPoi)
        {
            return BadRequest(
                "Bu kategoriye bağlı POI kayıtları olduğu için silinemez.");
        }

        category.IsDeleted = true;
        category.IsActive = false;
        category.ModifiedDate = DateTime.UtcNow;

        await _context.SaveChangesAsync();

        return Ok(new
        {
            message = "Kategori başarıyla silindi."
        });
    }
}