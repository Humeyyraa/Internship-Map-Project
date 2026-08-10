using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;

namespace MapApi.Hubs;

[Authorize]
public class VehicleSimulationHub : Hub
{
    public async Task FollowRoute(int routeId)
    {
        if (routeId <= 0)
        {
            throw new HubException(
                "Geçerli bir güzergah seçilmelidir."
            );
        }

        await Groups.AddToGroupAsync(
            Context.ConnectionId,
            GetRouteGroupName(routeId)
        );
    }

    public async Task StopFollowingRoute(int routeId)
    {
        if (routeId <= 0)
        {
            return;
        }

        await Groups.RemoveFromGroupAsync(
            Context.ConnectionId,
            GetRouteGroupName(routeId)
        );
    }

    private static string GetRouteGroupName(int routeId)
    {
        return $"route-{routeId}";
    }
}