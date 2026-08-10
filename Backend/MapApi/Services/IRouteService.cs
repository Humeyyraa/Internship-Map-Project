using MapApi.DTOs;

namespace MapApi.Services
{
    public interface IRouteService
    {
        object GetAllRoutes();

        object? GetRouteById(int id);

        object CreateRoute(RouteDto dto, int userId);

        bool UpdateRoute(int id, RouteDto dto, int userId);

        bool DeleteRoute(int id, int userId);
        Task<object> GenerateRouteAsync(
    int routeId,
    int userId
);
    }
}