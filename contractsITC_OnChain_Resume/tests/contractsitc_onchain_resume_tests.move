#[test_only]
module contractsitc_onchain_resume::contractsitc_onchain_resume_tests {
    use sui::test_scenario;
    use contractsitc_onchain_resume::contractsitc_onchain_resume::{Self, ITCCertificate, AdminCap};
    use std::string;

    #[test]
    fun test_mint_certificate() {
        let admin = @0xAD;
        let recipient = @0xDE;
        let mut scenario = test_scenario::begin(admin);

        // 1. Init
        {
            contractsitc_onchain_resume::init_for_testing(scenario.ctx());
        };

        // 2. Mint
        scenario.next_tx(admin);
        {
            let admin_cap = scenario.take_from_sender<AdminCap>();
            contractsitc_onchain_resume::mint_certificate(
                &admin_cap,
                b"SV001",
                b"Nguyen Van A",
                b"Blockchain Developer",
                b"2026-05-10",
                b"https://example.com/cert.png",
                recipient,
                scenario.ctx()
            );
            scenario.return_to_sender(admin_cap);
        };

        // 3. Verify
        scenario.next_tx(recipient);
        {
            let nft = scenario.take_from_sender<ITCCertificate>();
            assert!(contractsitc_onchain_resume::get_student_id(&nft) == &string::utf8(b"SV001"), 1);
            assert!(contractsitc_onchain_resume::get_full_name(&nft) == &string::utf8(b"Nguyen Van A"), 2);
            assert!(contractsitc_onchain_resume::get_certificate_name(&nft) == &string::utf8(b"Blockchain Developer"), 3);
            test_scenario::return_to_sender(&scenario, nft);
        };
        scenario.end();
    }
}
