using System.Security.Claims;
using MapApi.DTOs;
using MapApi.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using NetTopologySuite.Geometries;

namespace MapApi.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class RoutesController : ControllerBase
{
    private readonly IRouteService _routeService;
    private readonly IOsrmService _osrmService;

    public RoutesController(
        IRouteService routeService,
        IOsrmService osrmService)
    {
        _routeService = routeService;
        _osrmService = osrmService;
    }

    private int GetUserId()
    {
        var userId = User.FindFirst(
            ClaimTypes.NameIdentifier
        )?.Value;

        if (string.IsNullOrWhiteSpace(userId))
        {
            throw new Exception(
                "Kullanıcı bulunamadı."
            );
        }

        return int.Parse(userId);
    }

    [HttpGet]
    public IActionResult GetAll()
    {
        return Ok(
            _routeService.GetAllRoutes()
        );
    }

    [HttpGet("{id}")]
    public IActionResult GetById(int id)
    {
        var route =
            _routeService.GetRouteById(id);

        if (route == null)
        {
            return NotFound(
                "Güzergah bulunamadı."
            );
        }

        return Ok(route);
    }

    [HttpPost]
    public IActionResult Create(
        [FromBody] RouteDto dto)
    {
        try
        {
            var result =
                _routeService.CreateRoute(
                    dto,
                    GetUserId()
                );

            return Ok(result);
        }
        catch (Exception ex)
        {
            return BadRequest(ex.Message);
        }
    }

    [HttpPost("{id}/generate")]
    public async Task<IActionResult> GenerateRoute(
        int id)
    {
        try
        {
            var result =
                await _routeService.GenerateRouteAsync(
                    id,
                    GetUserId()
                );

            return Ok(result);
        }
        catch (Exception ex)
        {
            return BadRequest(ex.Message);
        }
    }

    // Rota Planla ekranı için alternatif rotaları getirir.
    [HttpPost("alternatives")]
    public async Task<IActionResult> GetAlternativeRoutes(
        [FromBody] AlternativeRouteRequestDto dto)
    {
        try
        {
            if (dto == null ||
                dto.Coordinates == null ||
                dto.Coordinates.Count < 2)
            {
                return BadRequest(
                    "Alternatif rota oluşturmak için başlangıç ve bitiş noktası gereklidir."
                );
            }

            var points = new List<Point>();

            foreach (var coordinate in dto.Coordinates)
            {
                if (double.IsNaN(coordinate.Longitude) ||
                    double.IsNaN(coordinate.Latitude) ||
                    double.IsInfinity(coordinate.Longitude) ||
                    double.IsInfinity(coordinate.Latitude))
                {
                    return BadRequest(
                        "Gönderilen rota koordinatlarından biri geçersiz."
                    );
                }

                if (coordinate.Longitude < -180 ||
                    coordinate.Longitude > 180 ||
                    coordinate.Latitude < -90 ||
                    coordinate.Latitude > 90)
                {
                    return BadRequest(
                        "Gönderilen rota koordinatlarından biri dünya koordinat sınırlarının dışında."
                    );
                }

                var point = new Point(
                    coordinate.Longitude,
                    coordinate.Latitude
                )
                {
                    SRID = 4326
                };

                points.Add(point);
            }

            var routes =
                await _osrmService
                    .CreateAlternativeRoutesAsync(points);
                    Console.WriteLine($"OSRM rota sayısı: {routes.Count}");

            var response = routes
                .Select((route, index) => new
                {
                    index,

                    distanceMeters =
                        route.DistanceMeters,

                    durationSeconds =
                        route.DurationSeconds,

                    geometry = new
                    {
                        type = "LineString",

                        coordinates =
                            route.Geometry.Coordinates
                                .Select(coordinate => new[]
                                {
                                    coordinate.X,
                                    coordinate.Y
                                })
                                .ToList()
                    }
                })
                .ToList();

            return Ok(response);
        }
        catch (Exception ex)
        {
            return BadRequest(ex.Message);
        }
    }

    [HttpPut("{id}")]
    public IActionResult Update(
        int id,
        [FromBody] RouteDto dto)
    {
        try
        {
            var result =
                _routeService.UpdateRoute(
                    id,
                    dto,
                    GetUserId()
                );

            if (!result)
            {
                return NotFound(
                    "Güzergah bulunamadı."
                );
            }

            return Ok(
                "Güzergah güncellendi."
            );
        }
        catch (Exception ex)
        {
            return BadRequest(ex.Message);
        }
    }

    [HttpDelete("{id}")]
    public IActionResult Delete(int id)
    {
        try
        {
            var result =
                _routeService.DeleteRoute(
                    id,
                    GetUserId()
                );

            if (!result)
            {
                return NotFound(
                    "Güzergah bulunamadı."
                );
            }

            return Ok(
                "Güzergah silindi."
            );
        }
        catch (Exception ex)
        {
            return BadRequest(ex.Message);
        }
    }
}