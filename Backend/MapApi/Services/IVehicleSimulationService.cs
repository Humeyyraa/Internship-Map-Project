namespace MapApi.Services;

public interface IVehicleSimulationService
{
    Task<object> StartAsync(
        int routeId,
        int userId
    );

    Task<object> StopAsync(
        int routeId,
        int userId
    );

    Task<object?> GetStatusAsync(
        int routeId
    );
}