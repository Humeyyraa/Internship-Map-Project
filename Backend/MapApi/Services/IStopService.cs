using MapApi.DTOs;

namespace MapApi.Services;

public interface IStopService
{
    object GetAllStops();

    object GetStopsByRouteId(int routeId);

    object? GetStopById(int id);

    object CreateStop(StopDto dto, int userId);

    bool UpdateStop(int id, StopDto dto, int userId);

    bool DeleteStop(int id, int userId);

    bool ReorderStops(
        StopReorderDto dto,
        int userId
    );
}