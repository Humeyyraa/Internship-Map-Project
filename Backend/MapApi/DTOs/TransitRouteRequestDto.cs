namespace MapApi.DTOs;

public class TransitRouteRequestDto
{
    public double StartLongitude { get; set; }

    public double StartLatitude { get; set; }

    public double EndLongitude { get; set; }

    public double EndLatitude { get; set; }

    /*
     * Başlangıç ve varış noktalarının çevresinde
     * aranacak maksimum durak mesafesi.
     */
    public double MaximumWalkingDistanceMeters { get; set; } = 1500;

    /*
     * İlk sürümde doğrudan yolculuk kullanılacak.
     * Daha sonra graph algoritmasında aktarma sayısını
     * sınırlamak için kullanılabilir.
     */
    public int MaximumTransferCount { get; set; } = 0;

    /*
     * En fazla kaç alternatif yolculuk döndürüleceği.
     */
    public int AlternativeCount { get; set; } = 3;
}