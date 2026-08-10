using MapApi.DTOs;

namespace MapApi.Services;

public interface ITransitRouteService
{
    Task<List<TransitRouteResultDto>> PlanRouteAsync(
        TransitRouteRequestDto request,
        CancellationToken cancellationToken = default
    );
}