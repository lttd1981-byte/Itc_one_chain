#[test_only]
module contractsitc_onchain_resume::job_manager_tests {
    use sui::test_scenario;
    use sui::coin;
    use sui::sui::SUI;
    use contractsitc_onchain_resume::job_manager::{Self, Job};
    use contractsitc_onchain_resume::contractsitc_onchain_resume::{Self, AdminCap, ITCCertificate};

    #[test]
    fun test_job_flow() {
        let employer = @0xA;
        let student = @0xB;
        let admin = @0xC;
        
        let mut scenario = test_scenario::begin(admin);

        // 1. Admin mints a certificate to the student
        {
            contractsitc_onchain_resume::init_for_testing(scenario.ctx());
        };
        scenario.next_tx(admin);
        {
            let admin_cap = scenario.take_from_sender<AdminCap>();
            contractsitc_onchain_resume::mint_certificate(
                &admin_cap, b"SV001", b"Student B", b"Sui Developer", b"2026", b"url", 
                student, scenario.ctx()
            );
            scenario.return_to_sender(admin_cap);
        };

        // 2. Employer creates a job
        scenario.next_tx(employer);
        {
            let reward = coin::mint_for_testing<SUI>(1000, scenario.ctx());
            job_manager::create_job(b"Build DApp", reward, scenario.ctx());
        };

        // 3. Student applies for the job
        scenario.next_tx(student);
        {
            let mut job = scenario.take_shared<Job>();
            let cert = scenario.take_from_sender<ITCCertificate>();
            
            job_manager::apply_for_job(&mut job, &cert, scenario.ctx());
            
            assert!(job_manager::get_status(&job) == 1, 1); // InProgress
            
            test_scenario::return_shared(job);
            scenario.return_to_sender(cert);
        };

        // 4. Employer confirms completion
        scenario.next_tx(employer);
        {
            let mut job = scenario.take_shared<Job>();
            job_manager::complete_job(&mut job, scenario.ctx());
            assert!(job_manager::get_status(&job) == 2, 2); // Completed
            test_scenario::return_shared(job);
        };

        // 5. Verify student received reward
        scenario.next_tx(student);
        {
            let reward_coin = scenario.take_from_sender<coin::Coin<SUI>>();
            assert!(coin::value(&reward_coin) == 1000, 3);
            scenario.return_to_sender(reward_coin);
        };

        scenario.end();
    }
}
