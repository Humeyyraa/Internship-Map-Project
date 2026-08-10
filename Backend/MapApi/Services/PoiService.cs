using MapApi.Data;
using MapApi.DTOs;
using MapApi.Models;
using Microsoft.EntityFrameworkCore;
using NetTopologySuite.IO;

namespace MapApi.Services
{
    public class PoiService : IPoiService
    {
        private readonly AppDbContext _context;

        public PoiService(AppDbContext context)
        {
            _context = context;
        }

        private bool IsInsideUserGeoAuthority(string wkt, int userId)
        {
            var result = _context.Database
                .SqlQueryRaw<int>(
                    @"
                    SELECT
                    CASE WHEN EXISTS (
                        SELECT 1
                        FROM ""GeoAuthorities"" ga
                        WHERE ga.""IsActive"" = TRUE
                          AND ga.""IsDeleted"" = FALSE
                          AND (
                                ga.""UserId"" = {0}
                                OR ga.""RoleId"" IN (
                                    SELECT ur.""RoleId""
                                    FROM ""UserRoles"" ur
                                    WHERE ur.""UserId"" = {0}
                                      AND ur.""IsActive"" = TRUE
                                      AND ur.""IsDeleted"" = FALSE
                                )
                          )
                          AND ST_Covers(
                                ST_GeomFromText(ga.""Wkt"", 4326),
                                ST_GeomFromText({1}, 4326)
                          )
                    )
                    THEN 1 ELSE 0 END AS ""Value""
                    ",
                    userId,
                    wkt
                )
                .FirstOrDefault();

            return result == 1;
        }

        public object GetAllPois()
        {
            var wktWriter = new WKTWriter();

            var pois = _context.Pois
                .Where(x =>
                    x.IsActive &&
                    !x.IsDeleted)
                .OrderByDescending(x => x.CreatedDate)
                .Select(x => new
                {
                    x.Id,
                    x.Name,
                    x.CategoryId,

                    CategoryName = x.Category != null
                        ? x.Category.Name
                        : "",

                    ParentCategoryId = x.Category != null
                        ? x.Category.ParentCategoryId
                        : null,

                    ParentCategoryName =
                        x.Category != null &&
                        x.Category.ParentCategory != null
                            ? x.Category.ParentCategory.Name
                            : null,

                    x.WorkingHours,
                    x.UserId,

                    Username = x.User != null
                        ? x.User.Username
                        : "",

                    x.IsActive,
                    x.IsDeleted,
                    x.CreatedDate,
                    x.ModifiedDate,

                    Geometry = x.Geometry
                })
                .ToList()
                .Select(x => new
                {
                    x.Id,
                    x.Name,
                    x.CategoryId,
                    x.CategoryName,
                    x.ParentCategoryId,
                    x.ParentCategoryName,
                    x.WorkingHours,
                    x.UserId,
                    x.Username,
                    x.IsActive,
                    x.IsDeleted,
                    x.CreatedDate,
                    x.ModifiedDate,
                    Wkt = wktWriter.Write(x.Geometry)
                })
                .ToList();

            return pois;
        }

        public object? GetPoiById(int id)
        {
            var poi = _context.Pois
                .Include(x => x.Category)
                    .ThenInclude(x => x!.ParentCategory)
                .Include(x => x.User)
                .FirstOrDefault(x =>
                    x.Id == id &&
                    !x.IsDeleted);

            if (poi == null)
            {
                return null;
            }

            var wktWriter = new WKTWriter();

            return new
            {
                poi.Id,
                poi.Name,
                poi.CategoryId,

                CategoryName = poi.Category?.Name ?? "",

                ParentCategoryId = poi.Category?.ParentCategoryId,

                ParentCategoryName =
                    poi.Category?.ParentCategory?.Name,

                poi.WorkingHours,
                poi.UserId,

                Username = poi.User?.Username ?? "",

                poi.IsActive,
                poi.IsDeleted,
                poi.CreatedDate,
                poi.ModifiedDate,

                Wkt = wktWriter.Write(poi.Geometry)
            };
        }

        public object CreatePoi(PoiDto dto, int userId)
        {
            if (string.IsNullOrWhiteSpace(dto.Name))
            {
                throw new Exception("POI adı zorunludur.");
            }

            if (string.IsNullOrWhiteSpace(dto.Wkt))
            {
                throw new Exception("POI konumu zorunludur.");
            }

            if (string.IsNullOrWhiteSpace(dto.WorkingHours))
            {
                throw new Exception("Mesai saatleri zorunludur.");
            }

            var category = _context.PoiCategories
                .FirstOrDefault(x =>
                    x.Id == dto.CategoryId &&
                    x.IsActive &&
                    !x.IsDeleted);

            if (category == null)
            {
                throw new Exception(
                    "Seçilen kategori bulunamadı veya aktif değil.");
            }

            if (!IsInsideUserGeoAuthority(dto.Wkt, userId))
            {
                throw new Exception(
                    "Bu alan dışında POI ekleme yetkiniz yok.");
            }

            var reader = new WKTReader();

            NetTopologySuite.Geometries.Geometry geometry;

            try
            {
                geometry = reader.Read(dto.Wkt);
            }
            catch
            {
                throw new Exception("Geçersiz POI konumu.");
            }

            if (geometry is not NetTopologySuite.Geometries.Point point)
            {
                throw new Exception(
                    "POI geometrisi yalnızca Point olabilir.");
            }

            point.SRID = 4326;

            var poi = new Poi
            {
                Name = dto.Name.Trim(),
                CategoryId = dto.CategoryId,
                WorkingHours = dto.WorkingHours.Trim(),
                Geometry = point,
                UserId = userId,
                IsActive = true,
                IsDeleted = false,
                CreatedDate = DateTime.UtcNow
            };

            _context.Pois.Add(poi);
            _context.SaveChanges();

            return new
            {
                message = "POI başarıyla eklendi.",
                poi.Id,
                poi.Name,
                poi.CategoryId,
                poi.WorkingHours,
                poi.UserId,
                poi.CreatedDate,
                Wkt = dto.Wkt
            };
        }

        public bool UpdatePoi(int id, PoiDto dto, int userId)
        {
            var poi = _context.Pois
                .FirstOrDefault(x =>
                    x.Id == id &&
                    !x.IsDeleted);

            if (poi == null)
            {
                return false;
            }

            // Admin dışındaki kullanıcı yalnızca kendi POI'sini güncelleyebilir.
            if (poi.UserId != userId)
            {
                throw new Exception(
                    "Bu POI kaydını güncelleme yetkiniz yok.");
            }

            if (string.IsNullOrWhiteSpace(dto.Name))
            {
                throw new Exception("POI adı zorunludur.");
            }

            var category = _context.PoiCategories
                .FirstOrDefault(x =>
                    x.Id == dto.CategoryId &&
                    x.IsActive &&
                    !x.IsDeleted);

            if (category == null)
            {
                throw new Exception(
                    "Seçilen kategori bulunamadı veya aktif değil.");
            }

            poi.Name = dto.Name.Trim();
            poi.CategoryId = dto.CategoryId;
            poi.WorkingHours = dto.WorkingHours?.Trim() ?? "";
            poi.ModifiedUserId = userId;
            poi.ModifiedDate = DateTime.UtcNow;

            if (!string.IsNullOrWhiteSpace(dto.Wkt))
            {
                if (!IsInsideUserGeoAuthority(dto.Wkt, userId))
                {
                    throw new Exception(
                        "Bu alan dışında POI konumlandırma yetkiniz yok.");
                }

                var reader = new WKTReader();

                NetTopologySuite.Geometries.Geometry geometry;

                try
                {
                    geometry = reader.Read(dto.Wkt);
                }
                catch
                {
                    throw new Exception("Geçersiz POI konumu.");
                }

                if (geometry is not NetTopologySuite.Geometries.Point point)
                {
                    throw new Exception(
                        "POI geometrisi yalnızca Point olabilir.");
                }

                point.SRID = 4326;
                poi.Geometry = point;
            }

            _context.SaveChanges();

            return true;
        }

        public bool DeletePoi(int id, int userId)
        {
            var poi = _context.Pois
                .FirstOrDefault(x =>
                    x.Id == id &&
                    !x.IsDeleted);

            if (poi == null)
            {
                return false;
            }

            if (poi.UserId != userId)
            {
                throw new Exception(
                    "Bu POI kaydını silme yetkiniz yok.");
            }

            poi.IsDeleted = true;
            poi.IsActive = false;
            poi.ModifiedUserId = userId;
            poi.ModifiedDate = DateTime.UtcNow;

            _context.SaveChanges();

            return true;
        }
    }
}